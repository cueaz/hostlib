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
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { API } from 'typescript/sync';
import node from '../../packages/node/package.json' with { type: 'json' };
import web from '../../packages/web/package.json' with { type: 'json' };
import type { Entry } from './graph.ts';
import { verify } from './verify.ts';

const packages = fileURLToPath(new URL('../../packages/', import.meta.url));
const hosts = [web, node];
type PackageName = 'web' | 'node' | 'cli';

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
  const original = native ? await import(native) : { globals: globalThis };
  for (const name of surface.exports) {
    if (!Object.hasOwn(original, name))
      throw new Error(`Missing runtime export ${path}#${name}`);
  }
  const code = native
    ? `export { ${surface.exports.join(', ')} } from '${native}';\n`
    : 'export const globals = globalThis;\n';
  if (files.has(js))
    strictEqual(files.get(js), code, `Conflicting output ${path}`);
  else {
    files.set(js, code);
    write(js, code);
  }

  const module = await import(pathToFileURL(js).href);
  deepStrictEqual(
    Object.keys(module).sort(),
    [...surface.exports].sort(),
    path,
  );

  for (const name of surface.exports)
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
  for (const pkg of hosts) {
    const host = pkg.name.slice('@hostlib/'.length);
    if (!entries.some((e) => e.path.startsWith(`${host}/`))) continue;
    for (const [key, output] of Object.entries(pkg.exports)) {
      const path = host + key.slice(1);
      const entry = entries.find((e) => e.path === path);
      if (!entry) throw new Error(`Unmapped entry ${path}`);

      const { surface } = entry;
      const types = join(dir, host, output.types);
      published.set(path, types);
      const js = join(dir, host, output.default);
      await emitRuntime(files, entry, js);
      write(types, entry.text);
      const specifier = JSON.stringify(
        `./${host}/${output.types.slice(2).replace(/\.d\.ts$/, '.js')}`,
      );
      const i = published.size;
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
  if (manifest['web/window']) {
    const pkg = import.meta.resolve('typescript/package.json');
    for (const file of ['LICENSE', 'NOTICE.txt'])
      copyFileSync(
        new URL(file, pkg),
        join(dir, 'web/dist', `typescript-${file}`),
      );
  }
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
