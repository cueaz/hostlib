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
import type { Entry } from './graph.ts';
import { type Host, hosts } from './hosts.ts';
import { lineSource, lines, maintenance } from './node.ts';
import { runtimeModule } from './runtime.ts';
import { verify } from './verify.ts';
import { verifyWorker } from './workerd.ts';

const packages = fileURLToPath(new URL('../../packages/', import.meta.url));

type PackageName = Host | 'cli' | 'lines';

const write = (path: string, text: string) => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
};

const names = (list: string[]) =>
  list.map((name) => JSON.stringify(name)).join(' | ') || 'never';

const createManifest = (entries: Entry[]) => {
  const manifest = Object.fromEntries(
    entries.map((entry) => [entry.path, entry.surface]),
  );
  strictEqual(
    Object.keys(manifest).length,
    entries.length,
    'Duplicate profile',
  );
  const ids = new Set(
    entries.flatMap(({ path, surface }) =>
      Object.keys(surface.declarations).map((name) => `${path}#${name}`),
    ),
  );
  for (const { path, surface } of entries) {
    const targets = [
      ...Object.values(surface.aliases),
      ...Object.values(surface.globalTargets),
      ...Object.values(surface.declarations).flatMap((d) => d.dependencies),
    ];
    for (const target of targets)
      if (!ids.has(target))
        throw new Error(`Dangling reference from ${path} to ${target}`);
  }
  return manifest;
};

const emitRuntime = async (
  files: Map<string, string>,
  entry: Entry,
  js: string,
) => {
  const { native, path, surface } = entry;
  const builtin = native?.startsWith('node:');
  const code = runtimeModule(entry);
  if (files.has(js))
    strictEqual(files.get(js), code, `Conflicting output ${path}`);
  else {
    files.set(js, code);
    write(js, code);
  }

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
  const files = new Map<string, string>();
  const checks = [
    'type Exact<A, B> = [A, B] extends [B, A] ? true : false;',
    'type Assert<T extends true> = T;',
  ];
  const manifest = createManifest(entries);
  write(join(dir, 'package.json'), '{"type":"module"}');
  const published = new Map<string, string>();
  const versions: Record<string, unknown> = {};
  const byPath = new Map(entries.map((entry) => [entry.path, entry]));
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
    const exports: Record<string, { types: string; default: string } | null> = {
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
    const outputs = Object.entries(exports).flatMap(([pattern, output]) => {
      if (!output) return [];
      if (!pattern.endsWith('/*')) return [{ key: pattern, output }];
      const prefix = pattern.slice(0, -1);
      const root = host + prefix.slice(1);
      return entries
        .filter(
          (e) =>
            e.path.startsWith(root) &&
            !Object.hasOwn(exports, `.${e.path.slice(host.length)}`),
        )
        .map((entry) => {
          const name = entry.path.slice(root.length);
          return {
            key: prefix + name,
            output: {
              types: output.types.replace('*', name),
              default: output.default.replace('*', name),
            },
          };
        });
    });
    for (const { key, output } of outputs) {
      const path = host + key.slice(1);
      const entry = byPath.get(path);
      if (!entry) throw new Error(`Unmapped entry ${path}`);

      const { surface } = entry;
      const types = join(dir, host, output.types);
      published.set(path, types);
      const js = join(dir, host, output.default);
      await emitRuntime(files, entry, js);
      write(types, entry.text);
      for (const [name, content] of entry.support ?? [])
        write(join(dirname(types), name), content);
      const specifier = JSON.stringify(
        `./${host}/${output.types.slice(2).replace(/\.d\.(c?)ts$/, '.$1js')}`,
      );
      const i = published.size;
      if (entry.native?.startsWith('node:'))
        checks.push(`import ${specifier};`);
      else
        checks.push(
          `type Values${i} = Assert<Exact<keyof typeof import(${specifier}), ${names(surface.exports)}>>;`,
        );
      if (surface.globals)
        checks.push(
          `type Globals${i} = Assert<Exact<keyof import(${specifier}).Globals, keyof typeof globalThis | ${names(['globalThis', ...surface.globals])}>>;`,
        );
    }
  }
  deepStrictEqual(
    [...published.keys()].sort(),
    Object.keys(manifest).sort(),
    'Unpublished entry',
  );
  const probe = join(dir, 'consumer.mts');
  write(probe, checks.join('\n'));
  verify(api, probe, published, entries);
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
  const coverage = Object.fromEntries(
    entries.map((entry) => {
      if (!entry.inventory) throw new Error(`Missing inventory: ${entry.path}`);
      return [entry.path, entry.inventory];
    }),
  );
  write(
    join(dir, 'cli/dist/coverage.json'),
    `${JSON.stringify({ schema: 1, profiles: coverage })}\n`,
  );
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
