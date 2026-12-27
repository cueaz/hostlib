/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { deepStrictEqual, strictEqual } from 'node:assert';
import { execFileSync } from 'node:child_process';
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { isBuiltin } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { API } from 'typescript/sync';
import { type ExportMap, resolveExport } from './exports.ts';
import type { Entry } from './graph.ts';
import { type Host, hosts } from './hosts.ts';
import { lineSource, lines, maintenance } from './node.ts';
import { type Output, stageProjection } from './projection.ts';
import { verifyWorker } from './workerd.ts';

const packages = fileURLToPath(new URL('../../packages/', import.meta.url));

type PackageName = Host | 'cli' | 'lines';

const write = (path: string, text: string) => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
};

const verifyRuntime = async (entry: Entry, js: string) => {
  const { native, path, surface } = entry;
  const builtin = native?.startsWith('node:');
  if (
    native?.startsWith('cloudflare:') ||
    (native && builtin && !isBuiltin(native))
  )
    return;
  const original = native ? await import(native) : { globals: globalThis };
  const expected = builtin ? Object.keys(original) : surface.exports;
  for (const name of expected) {
    if (!Object.hasOwn(original, name))
      throw new Error(`Missing runtime export ${path}#${name}`);
  }
  const module = await import(pathToFileURL(js).href);
  deepStrictEqual(Object.keys(module).sort(), [...expected].sort(), path);

  for (const name of expected)
    strictEqual(module[name], original[name], `${path}#${name}`);
};

const compileCli = (dir: string) => {
  const output = join(dir, 'cli/dist/profile');
  const build = join(dir, 'compiled');
  execFileSync(
    process.execPath,
    [
      fileURLToPath(
        new URL('./bin/tsc', import.meta.resolve('typescript/package.json')),
      ),
      '--ignoreConfig',
      '--target',
      'esnext',
      '--module',
      'nodenext',
      '--strict',
      '--types',
      'node',
      '--resolveJsonModule',
      '--rewriteRelativeImportExtensions',
      '--outDir',
      build,
      '--rootDir',
      join(packages, '..'),
      '--noUncheckedIndexedAccess',
      '--exactOptionalPropertyTypes',
      join(packages, '../apps/cli/src/bin.ts'),
      fileURLToPath(new URL('./profile.ts', import.meta.url)),
    ],
    { stdio: 'inherit' },
  );
  renameSync(join(build, 'tools/generator'), output);
  for (const name of readdirSync(join(build, 'apps/cli/src')))
    renameSync(join(build, 'apps/cli/src', name), join(dir, 'cli/dist', name));
  chmodSync(join(dir, 'cli/dist/bin.js'), 0o755);
  mkdirSync(join(output, 'LICENSES'));
  copyFileSync(hosts.workerd.license, join(output, hosts.workerd.notice));
};

const stage = async (api: API, dir: string, entries: Entry[]) => {
  const planned: Output[] = [];
  write(join(dir, 'package.json'), '{"type":"module"}');
  const versions: Record<string, unknown> = {};
  const byPath = new Map(entries.map((entry) => [entry.path, entry]));
  strictEqual(byPath.size, entries.length, 'Duplicate profile');
  for (const [host, { pkg, license, notice, inputs }] of Object.entries(
    hosts,
  )) {
    strictEqual(pkg.name, `@hostlib/${host}`);
    if (!entries.some((e) => e.path.startsWith(`${host}/`))) continue;
    mkdirSync(join(dir, host, 'dist/LICENSES'), { recursive: true });
    copyFileSync(license, join(dir, host, 'dist', notice));
    const metadata = { version: pkg.version, inputs: inputs() };
    versions[pkg.name] = metadata;
    write(
      join(dir, host, 'dist/versions.json'),
      `${JSON.stringify(metadata, null, 2)}\n`,
    );
    const exports: ExportMap = {
      ...pkg.exports,
    };
    if (host === 'node') {
      if (
        !hosts.node
          .inputs()
          ['@types/node'].startsWith(`${pkg.version.split('.')[0]}.`)
      )
        throw new Error('Node package major mismatch');
      for (const line of lines) {
        if (!byPath.has(`node/v${line}/globals`)) continue;
        exports[`./v${line}/globals`] = {
          types: `./dist/v${line}/globals.d.ts`,
          default: `./dist/v${line}/globals.js`,
        };
      }
    }
    for (const [key, target] of Object.entries(exports))
      if (target && !key.endsWith('/*') && !byPath.has(host + key.slice(1)))
        throw new Error(`Unmapped entry ${host}${key.slice(1)}`);
    for (const entry of entries) {
      if (!entry.path.startsWith(`${host}/`)) continue;
      const output = resolveExport(
        exports,
        `.${entry.path.slice(host.length)}`,
      );
      // The snapshot CLI follows Node's resolved JS path to its declaration.
      if (
        host === 'web' &&
        output.types !== output.default.replace(/\.js$/, '.d.ts')
      )
        throw new Error(`Expected paired Web declaration for ${entry.path}`);
      planned.push({
        entry,
        types: `${host}/${output.types.slice(2)}`,
        js: `${host}/${output.default.slice(2)}`,
      });
    }
  }
  deepStrictEqual(
    planned.map(({ entry }) => entry.path).sort(),
    [...byPath.keys()].sort(),
    'Unpublished entry',
  );
  const { manifest, coverage } = stageProjection(api, dir, planned);
  for (const { entry, js } of planned)
    await verifyRuntime(entry, join(dir, js));
  for (const line of lines) {
    if (!manifest[`node/v${line}/globals`]) continue;
    const base = join(dir, 'lines/dist', String(line));
    mkdirSync(base, { recursive: true });
    renameSync(join(dir, `node/dist/v${line}`), join(base, 'dist'));
    const { node, undici } = lineSource(line);
    const metadata = {
      version: maintenance[line],
      inputs: { '@types/node': node.version, 'undici-types': undici.version },
    };
    versions[`@hostlib/node@${line}`] = metadata;
    write(
      join(base, 'dist/versions.json'),
      `${JSON.stringify(metadata, null, 2)}\n`,
    );
    const { scripts, ...pkg } = hosts.node.pkg;
    write(
      join(base, 'package.json'),
      `${JSON.stringify({ ...pkg, version: maintenance[line] }, null, 2)}\n`,
    );
    copyFileSync(join(packages, 'node/README.md'), join(base, 'README.md'));
    copyFileSync(join(packages, '../LICENSE'), join(base, 'LICENSE'));
  }
  if (manifest['workerd/globals'])
    verifyWorker(join(dir, 'workerd/dist'), manifest);
  write(
    join(dir, 'cli/dist/versions.json'),
    `${JSON.stringify(versions, null, 2)}\n`,
  );
  write(join(dir, 'cli/dist/coverage.json'), `${JSON.stringify(coverage)}\n`);
  write(join(dir, 'cli/dist/manifest.json'), `${JSON.stringify(manifest)}\n`);
};

// Validate the complete staging tree before replacing any previous outputs.
// Staging beside the packages keeps directory renames on one filesystem.
export const emit = async (
  api: API,
  entries: Entry[],
  targets: PackageName[],
  root = packages,
) => {
  const dir = mkdtempSync(join(root, '.stage-'));
  const destination = (target: PackageName) =>
    target === 'cli' && root === packages
      ? join(root, '../apps/cli/dist')
      : target === 'lines'
        ? join(root, 'node/lines')
        : join(root, target, 'dist');
  const changed: PackageName[] = [];
  let preserveBackup = false;
  try {
    await stage(api, dir, entries);
    if (targets.includes('cli')) compileCli(dir);
    const outputs = targets.slice();
    if (targets.includes('node')) {
      // Replace the previous tree even when the last maintenance line expires.
      mkdirSync(join(dir, 'lines/dist'), { recursive: true });
      outputs.push('lines');
    }
    for (const target of outputs) {
      const dest = destination(target);
      const backup = join(dir, `old-${target}`);
      if (existsSync(dest)) renameSync(dest, backup);
      changed.push(target);
      renameSync(join(dir, target, 'dist'), dest);
    }
  } catch (error) {
    preserveBackup = true;
    for (const target of changed.reverse()) {
      const dest = destination(target);
      if (existsSync(dest)) renameSync(dest, join(dir, target, 'dist'));
      const backup = join(dir, `old-${target}`);
      if (existsSync(backup)) renameSync(backup, dest);
    }
    preserveBackup = false;
    throw error;
  } finally {
    if (!preserveBackup) rmSync(dir, { recursive: true, force: true });
  }
};
