/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { execFileSync } from 'node:child_process';
import { appendFileSync, cpSync, mkdtempDisposableSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import type { Inventory } from '../generator/inventory.ts';
import { audit } from '../supply.ts';
import { compareCoverage, compareDeclarations } from './compatibility.ts';
import { compare, nodeVersions, read, update, write } from './upstream.ts';

export const packages = () => {
  const lines = read(nodeVersions);
  return new Map(
    Object.entries({
      cli: 'apps/cli',
      unplugin: 'packages/unplugin',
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
// The plugin has no host index entries. Waiting for its first npm registration
// must not stall host updates or mix unregistered packages into a host batch.
export const releaseBatch = (
  items: ReturnType<typeof pending>,
  mode: string,
) => {
  if (mode === 'attest') return [];
  const active = items.filter(
    (item) => item.key !== 'unplugin' || !item.bootstrap,
  );
  if (['verify', 'retry', 'authored'].includes(mode))
    return active.length ? active : items;
  if (active.some((item) => item.bootstrap)) return active;
  return active.filter(
    (item) => item.key === 'cli' || item.name === `@hostlib/${mode}`,
  );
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
export const aligned = (version: string, upstream: string) => {
  const base = `${upstream.split('.').slice(0, 2).join('.')}.0`;
  compare(upstream, version);
  if (compare(base, version) > 0) return base;
  if (!version.startsWith(base.slice(0, -1)))
    throw new Error('Upstream version regression');
  return bump(version, false);
};
export const synchronize = async (host: string, refresh = update) => {
  using tmp = mkdtempDisposableSync(join(tmpdir(), 'hostlib-previous-'));
  write(join(tmp.path, 'package.json'), { type: 'module' });
  const primary = read('packages/node/package.json').version;
  const before = profiles(
    primary,
    read('apps/cli/dist/coverage.json').profiles,
  );
  const old = packages();
  for (const [key, path] of old)
    if (key !== 'cli' && key !== 'unplugin')
      cpSync(`${path}/dist`, join(tmp.path, key, 'dist'), { recursive: true });
  if (!(await refresh(host))) return false;
  pnpm('install', '--ignore-scripts', '--no-frozen-lockfile');
  audit(
    execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
  );
  pnpm('build');
  const active = read('packages/node/package.json').version;
  const moved = primary !== active;
  const next = profiles(active, read('apps/cli/dist/coverage.json').profiles);
  const lines = read(nodeVersions);
  const retired = [...old.keys()].filter(
    (key) => /^node\d+$/.test(key) && !Object.hasOwn(lines, key.slice(4)),
  );
  if (retired.length && host !== 'node')
    throw new Error('Unexpected Node retirement');
  for (const key of retired) {
    const prefix = `node/v${key.slice(4)}/`;
    for (const profile of Object.keys(before))
      if (profile.startsWith(prefix)) delete before[profile];
    if (Object.keys(next).some((path) => path.startsWith(prefix)))
      throw new Error(`Stale retired profile ${key}`);
  }
  const report = compareCoverage(before, next);
  const planned: string[] = [];
  for (const [key, dir] of packages()) {
    if (key === 'cli' || key === 'unplugin' || (key === 'node' && moved))
      continue;
    const baseline =
      moved && key === `node${primary.split('.')[0]}` ? 'node' : key;
    if (!old.has(baseline)) {
      if (host !== 'node' || !/^node\d+$/.test(key))
        throw new Error(`Unexpected new package ${key}`);
      planned.push(key);
      continue;
    }
    const previous = join(tmp.path, baseline);
    if (JSON.stringify(inputs(previous)) === JSON.stringify(inputs(dir)))
      continue;
    if (!key.startsWith(host))
      throw new Error(`Unexpected inputs changed for ${key}`);
    const changes = new Set<string>();
    const prefix = key.startsWith('node')
      ? `node/v${inputs(dir)['@types/node'].split('.')[0]}/`
      : `${key}/`;
    const delta = compareDeclarations(
      join(previous, 'dist'),
      resolve(dir, 'dist'),
      { prefix, before, after: next, changes },
    );
    report.issues.push(...delta.issues.map((issue) => `${key}: ${issue}`));
    if (changes.size) {
      const summary = [
        '### Potentially breaking upstream declarations',
        ...[...changes].map((id) => `- ${id}`),
        '',
      ].join('\n');
      console.log(summary);
      if (process.env.GITHUB_STEP_SUMMARY)
        appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
    }
    planned.push(key);
    if (key.startsWith('node') && key !== 'node')
      lines[key.slice(4)] = aligned(
        lines[key.slice(4)],
        inputs(dir)['@types/node'],
      );
    else {
      const file = `${dir}/package.json`;
      const pkg = read(file);
      pkg.version =
        key === 'web'
          ? changes.size
            ? `${Number(pkg.version.split('.')[0]) + 1}.0.0`
            : bump(pkg.version, delta.added)
          : aligned(
              pkg.version,
              inputs(dir)[
                key === 'node' ? '@types/node' : '@cloudflare/workers-types'
              ],
            );
      write(file, pkg);
    }
  }
  if (report.issues.length)
    throw new Error(
      `Review required: ${JSON.stringify(report.issues.slice(0, 50))}`,
    );
  if (!planned.length && !moved && !retired.length)
    throw new Error('Catalog changed without updated inputs');
  write(nodeVersions, lines);
  const cli = read('apps/cli/package.json');
  cli.version = retired.length
    ? `${Number(cli.version.split('.')[0]) + 1}.0.0`
    : bump(cli.version, report.added || moved);
  write('apps/cli/package.json', cli);
  pnpm('build');
  return true;
};
