/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { strictEqual } from 'node:assert';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, posix } from 'node:path';
import type { API } from 'typescript/sync';
import type { Entry } from './graph.ts';
import { runtimeModule } from './runtime.ts';
import { verify } from './verify.ts';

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

export type Output = { entry: Entry; types: string; js: string };

// All paths are relative to a disposable staging tree. Resolve every producer
// before writing so the result cannot depend on the order of the adapters.
export const stageProjection = (api: API, dir: string, outputs: Output[]) => {
  const entries = outputs.map(({ entry }) => entry);
  const manifest = createManifest(entries);
  const profiles = Object.fromEntries(
    entries.map(({ path, inventory }) => {
      if (!inventory) throw new Error(`Missing inventory: ${path}`);
      return [path, inventory];
    }),
  );
  const files = new Map<string, string>();
  const add = (path: string, text: string) => {
    if (
      path.includes('\\') ||
      path.includes(':') ||
      path.split('/').some((part) => !part || part === '.' || part === '..')
    )
      throw new Error(`Invalid output path: ${path}`);
    const previous = files.get(path);
    if (previous !== undefined && previous !== text)
      throw new Error(`Conflicting output: ${path}`);
    files.set(path, text);
  };
  const checks = [
    'type Exact<A, B> = [A, B] extends [B, A] ? true : false;',
    'type Assert<T extends true> = T;',
  ];
  const published = new Map<string, string>();
  for (const { entry, types, js } of outputs) {
    const { surface, path } = entry;
    add(types, entry.text);
    add(js, runtimeModule(entry));
    for (const [file, text] of entry.support ?? [])
      add(`${posix.dirname(types)}/${file}`, text);
    published.set(path, join(dir, types));
    const specifier = JSON.stringify(
      `./${types.replace(/\.d\.(c?)ts$/, '.$1js')}`,
    );
    const i = published.size;
    if (entry.native?.startsWith('node:')) checks.push(`import ${specifier};`);
    else
      checks.push(
        `type Values${i} = Assert<Exact<keyof typeof import(${specifier}), ${names(surface.exports)}>>;`,
      );
    if (surface.globals)
      checks.push(
        `type Globals${i} = Assert<Exact<keyof import(${specifier}).Globals, keyof typeof globalThis | ${names(['globalThis', ...surface.globals])}>>;`,
      );
  }
  add('consumer.mts', checks.join('\n'));
  for (const [file, text] of files) {
    const path = join(dir, file);
    if (existsSync(path)) throw new Error(`Conflicting output: ${file}`);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text, { flag: 'wx' });
  }
  verify(api, join(dir, 'consumer.mts'), published, entries);
  return { manifest, coverage: { schema: 1, profiles } };
};
