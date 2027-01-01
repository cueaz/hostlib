/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { deepStrictEqual, ok, strictEqual } from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Schedule } from '../tools/release/lifecycle.ts';
import { pending, synchronize } from '../tools/release/plan.ts';
import {
  catalogRow,
  nodeVersions,
  read,
  update,
  write,
} from '../tools/release/upstream.ts';
import { validateIndex } from '../tools/release/validate.ts';
import { rehearse } from './release.ts';

// Only tools/matrix.ts creates this disposable repository. Never rewrite a checkout.
if (
  existsSync('.git') ||
  !process.cwd().split('/').at(-1)?.startsWith('hostlib-matrix-')
)
  throw new Error('Expected disposable matrix workspace');

const git = (...args: string[]) =>
  execFileSync('git', args, { encoding: 'utf8' }).trim();

git('init', '-q');
for (const [key, value] of Object.entries({
  'user.name': 'test',
  'user.email': 'test@example.invalid',
  'commit.gpgsign': 'false',
  'core.hooksPath': resolve('.git/no-hooks'),
}))
  git('config', key, value);

const primary = 'packages/node/package.json';
const pkg = read(primary);
const major = pkg.version.split('.')[0] as string;
const older = read(nodeVersions);
const previous = Object.keys(older).at(-1);

const pins = Object.keys(older).map(
  (line) =>
    read(`packages/node/lines/${line}/dist/versions.json`).inputs[
      '@types/node'
    ] as string,
);

const latest = read('packages/node/dist/versions.json').inputs[
  '@types/node'
] as string;

const schedule: Schedule = Object.fromEntries(
  Object.keys(older).map((line) => [
    `v${line}`,
    { start: '2010-01-01', lts: '2011-01-01', end: '2030-12-31' },
  ]),
);
schedule[`v${major}`] = {
  alpha: '2029-01-01',
  start: '2030-01-01',
  lts: '2030-06-01',
  maintenance: '2031-01-01',
  end: '2032-12-31',
};

const pnpm = (...args: string[]) =>
  execFileSync('pnpm', args, { stdio: 'inherit' });

const refresh = (day: string) => (host: string) =>
  update(
    host,
    async () => [latest, ...pins],
    async () => schedule,
    day,
  );

const tags = new Set<string>();

const finalize = () => {
  for (const item of pending(tags)) tags.add(item.tag);
  deepStrictEqual(pending(tags), []);
};

const checkpoint = (message: string) => {
  git('add', '-A');
  if (tags.size) validateIndex();
  git('commit', '-qm', message);
  finalize();
};

if (previous) {
  // Start with the actual former primary package and its matching declarations.
  const workspace = 'pnpm-workspace.yaml';
  const catalog = readFileSync(workspace, 'utf8').split('\n');
  const alias = `node${previous}`;
  catalog.splice(catalogRow(catalog, alias), 1);
  catalog[catalogRow(catalog, '@types/node')] =
    `  '@types/node': ${pins.at(-1)}`;
  writeFileSync(workspace, catalog.join('\n'));
  const root = read('package.json');
  delete root.devDependencies[alias];
  write('package.json', root);
  write(primary, { ...pkg, version: older[previous] });
  delete older[previous];
  write(nodeVersions, older);
  pnpm(
    'install',
    '--ignore-scripts',
    '--no-frozen-lockfile',
    '--ignore-pnpmfile',
  );
  execFileSync(process.execPath, ['tools/supply.ts'], { stdio: 'inherit' });
  pnpm('build');
  checkpoint('baseline');
  strictEqual(await refresh('2029-12-31')('node'), false);
  strictEqual(await synchronize('node', refresh('2030-01-01')), true);
  deepStrictEqual(
    pending(tags).map((i) => [i.key, i.distTag]),
    [
      ['cli', 'latest'],
      ['node', 'latest'],
    ],
  );
  strictEqual(
    read(primary).version,
    `${latest.split('.').slice(0, 2).join('.')}.0`,
  );
  strictEqual(read(nodeVersions)[previous].split('.')[0], previous);
} else checkpoint('single supported line');

const exercise = async (name: string) => {
  const dir = resolve('.git', name);
  execFileSync('pnpm', ['test:pack'], {
    stdio: 'inherit',
    env: { ...process.env, HOSTLIB_CANDIDATES: dir },
  });
  for (const item of pending(tags)) await rehearse(dir, item.key);
  checkpoint(name);
};

if (previous) await exercise('current');
else pnpm('test:pack');
strictEqual(await refresh('2030-06-01')('node'), false);
strictEqual(await refresh('2030-12-31')('node'), false);
if (previous) {
  const before = read('apps/cli/package.json').version;
  strictEqual(await synchronize('node', refresh('2031-01-01')), true);
  if (before.startsWith('0.'))
    strictEqual(
      read('apps/cli/package.json').version,
      `0.${Number(before.split('.')[1]) + 1}.0`,
    );
  deepStrictEqual(read(nodeVersions), {});
  deepStrictEqual(readdirSync('packages/node/lines'), []);
  deepStrictEqual(
    pending(tags).map((i) => i.key),
    ['cli'],
  );
  ok(
    !Object.keys(read('apps/cli/dist/manifest.json')).some((k) =>
      /^node\/v\d+\//.test(k),
    ),
  );
  await exercise('retirement');
}
strictEqual(await refresh('2031-01-02')('node'), false);
strictEqual(git('status', '--porcelain'), '');
console.log('Node lifecycle passed', { previous, major });
