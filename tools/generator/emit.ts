/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { deepStrictEqual, strictEqual } from 'node:assert';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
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
import { banner } from './license.ts';
import { verify } from './verify.ts';
import { verifyWorker } from './workerd.ts';

const packages = fileURLToPath(new URL('../../packages/', import.meta.url));

type PackageName = Host | 'cli';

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
  { native, path, surface }: Entry,
  js: string,
) => {
  const builtin = native?.startsWith('node:');
  const runtime =
    surface.exports.length === 0 && !native
      ? 'export {};\n'
      : builtin
        ? `export * from '${native}';\nexport { default } from '${native}';\n`
        : native
          ? `export { ${surface.exports.join(', ')} } from '${native}';\n`
          : 'export const globals = globalThis;\n';
  const code = `${banner()}\n${runtime}`;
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
    mkdirSync(join(dir, host, 'dist'), { recursive: true });
    copyFileSync(license, join(dir, host, 'dist', notice));
    const metadata = { version: pkg.version, inputs: inputs() };
    versions[pkg.name] = metadata;
    write(
      join(dir, host, 'dist/versions.json'),
      `${JSON.stringify(metadata, null, 2)}\n`,
    );
    const outputs = Object.entries(pkg.exports).flatMap(([pattern, output]) => {
      if (!output) return [];
      if (!pattern.endsWith('/*')) return [{ key: pattern, output }];
      const prefix = pattern.slice(0, -1);
      const root = host + prefix.slice(1);
      return entries
        .filter(
          (e) =>
            e.path.startsWith(root) &&
            !Object.hasOwn(pkg.exports, `.${e.path.slice(host.length)}`),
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
        write(join(dir, host, 'dist', name), content);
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
          `type Globals${i} = Assert<Exact<keyof import(${specifier}).Globals, ${names(['globalThis', ...surface.globals])}>>;`,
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
  if (manifest['workerd/globals'])
    verifyWorker(join(dir, 'workerd/dist'), manifest);
  write(
    join(dir, 'cli/dist/versions.json'),
    `${JSON.stringify(versions, null, 2)}\n`,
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
  const changed: string[] = [];
  let preserveBackup = false;
  try {
    await stage(api, dir, entries);
    for (const target of targets) {
      const dest = join(root, target, 'dist');
      const backup = join(dir, `old-${target}`);
      if (existsSync(dest)) renameSync(dest, backup);
      changed.push(target);
      renameSync(join(dir, target, 'dist'), dest);
    }
  } catch (error) {
    preserveBackup = true;
    for (const target of changed.reverse()) {
      const dest = join(root, target, 'dist');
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
