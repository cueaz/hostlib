/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempDisposableSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import type { Inventory } from '../generator/inventory.ts';
import { compareCoverage, compareDeclarations } from './compatibility.ts';
import { compare, nodeVersions, read, update, write } from './upstream.ts';

export const packages = () => {
  const lines = read(nodeVersions);
  return new Map(
    Object.entries({
      cli: 'apps/cli',
      web: 'packages/web',
      workerd: 'packages/workerd',
      node: 'packages/node',
      ...Object.fromEntries(
        Object.keys(lines).map((line) => [
          `node${line}`,
          `packages/node/lines/${line}`,
        ]),
      ),
    }),
  );
};
export const pending = (tags: Set<string>) => {
  return [...packages()].flatMap(([key, dir]) => {
    const { name, version } = read(`${dir}/package.json`);
    compare(version, version);
    const tag = `${name.split('/').at(-1)}-v${version}`;
    if (tags.has(tag)) return [];
    return [
      {
        key,
        name,
        version,
        tag,
        bootstrap:
          !/^node\d+$/.test(key) &&
          ![...tags].some(
            (t) =>
              t.startsWith(`${name.split('/').at(-1)}-v`) &&
              /^\d+\.\d+\.\d+$/.test(t.split('-v').at(-1)!),
          ),
        distTag: /^node\d+$/.test(key) ? `node-${key.slice(4)}` : 'latest',
      },
    ];
  });
};
export const bump = (version: string, minor: boolean) => {
  compare(version, version);
  const [major, m = 0, p = 0] = version.split('.').map(Number);
  return minor ? `${major}.${m + 1}.0` : `${major}.${m}.${p + 1}`;
};
const pnpm = (...args: string[]) =>
  execFileSync('pnpm', args, { stdio: 'inherit' });
const profiles = (version: string, items: Record<string, Inventory>) =>
  Object.fromEntries(
    Object.entries(items).map(([key, value]) => [
      key.replace(/^node\/(?!v\d+\/)/, `node/v${version.split('.')[0]}/`),
      Object.fromEntries(
        Object.entries(value).map(([id, item]) => [
          id,
          {
            ...item,
            reason: item.reason?.replace(
              /^node\/(?!v\d+\/)/,
              `node/v${version.split('.')[0]}/`,
            ),
          },
        ]),
      ) as Inventory,
    ]),
  );
const inputs = (path: string) => read(`${path}/dist/versions.json`).inputs;
const increment = (dir: string, minor: boolean) => {
  const file = `${dir}/package.json`,
    pkg = read(file);
  pkg.version = bump(pkg.version, minor);
  write(file, pkg);
};
export const synchronize = async (host: string) => {
  using tmp = mkdtempDisposableSync(join(tmpdir(), 'hostlib-previous-'));
  write(join(tmp.path, 'package.json'), { type: 'module' });
  const primary = read('packages/node/package.json').version;
  const before = profiles(
    primary,
    read('apps/cli/dist/coverage.json').profiles,
  );
  const old = packages();
  for (const [key, path] of old)
    if (key !== 'cli')
      cpSync(`${path}/dist`, join(tmp.path, key, 'dist'), { recursive: true });
  if (!(await update(host))) return false;
  pnpm('install', '--ignore-scripts', '--no-frozen-lockfile');
  pnpm('build');
  const active = read('packages/node/package.json').version;
  const moved = primary !== active;
  const next = profiles(active, read('apps/cli/dist/coverage.json').profiles);
  const report = compareCoverage(before, next);
  const lines = read(nodeVersions);
  let minor = report.added;
  const planned: string[] = [];
  for (const [key, dir] of packages()) {
    if (key === 'cli' || (key === 'node' && moved)) continue;
    const baseline =
      moved && key === `node${primary.split('.')[0]}` ? 'node' : key;
    const previous = join(tmp.path, baseline);
    if (JSON.stringify(inputs(previous)) === JSON.stringify(inputs(dir)))
      continue;
    const delta = compareDeclarations(
      join(previous, 'dist'),
      resolve(dir, 'dist'),
    );
    report.issues.push(...delta.issues.map((issue) => `${key}: ${issue}`));
    minor ||= delta.added;
    planned.push(key);
    if (key.startsWith('node') && key !== 'node')
      lines[key.slice(4)] = bump(lines[key.slice(4)], delta.added);
    else increment(dir, delta.added);
  }
  if (report.issues.length)
    throw new Error(
      `Review required: ${JSON.stringify(report.issues.slice(0, 50))}`,
    );
  if (!planned.length && !moved)
    throw new Error('Catalog changed without updated inputs');
  write(nodeVersions, lines);
  increment('apps/cli', minor);
  pnpm('build');
  return true;
};
