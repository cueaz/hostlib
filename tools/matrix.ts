/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { strictEqual } from 'node:assert';
import { execFileSync } from 'node:child_process';
import {
  copyFileSync,
  mkdirSync,
  mkdtempDisposableSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

// Exercise real published inputs without rewriting the maintainer's checkout.
// Pin the adjacent versions so a network update cannot change the test case.
const cases: Record<string, Record<string, string>> = {
  node: { '@types/node': '26.6.10' },
  web: { '@mdn/browser-compat-data': '8.1.12' },
  workerd: {
    '@cloudflare/workers-types': '5.20261216.1',
    workerd: '1.20261216.1',
  },
};
const host = process.argv[2] ?? '';
if (!Object.hasOwn(cases, host))
  throw new Error('Expected web, node or workerd');
using workspace = mkdtempDisposableSync(join(tmpdir(), 'hostlib-matrix-'));
const cwd = workspace.path;
const paths = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' })
  .split('\0')
  .filter(Boolean);
for (const path of paths) {
  const dest = join(cwd, path);
  mkdirSync(dirname(dest), { recursive: true });
  copyFileSync(path, dest);
}
// This historical binary predates the public compatibility contract.
if (host === 'workerd') {
  writeFileSync(
    join(cwd, 'tools/generator/standard.json'),
    JSON.stringify({ compatibilityDate: '2026-12-16', compatibilityFlags: [] }),
  );
}
const nodeMajor = JSON.parse(
  readFileSync(join(cwd, 'packages/node/package.json'), 'utf8'),
).version.split('.')[0];
const maintained = host === 'node' && nodeMajor !== '26';
const file = join(cwd, 'pnpm-workspace.yaml');
let catalog = readFileSync(file, 'utf8');
for (const [name, version] of Object.entries(cases[host]!)) {
  const key = maintained ? 'node26' : name.startsWith('@') ? `'${name}'` : name;
  const lines = catalog.split('\n');
  const found = lines.filter((line) => line.startsWith(`  ${key}: `));
  strictEqual(found.length, 1, name);
  catalog = catalog.replace(
    found[0]!,
    `  ${key}: ${maintained ? 'npm:@types/node@' : ''}${version}`,
  );
}
writeFileSync(file, catalog);
const run = (...args: string[]) =>
  execFileSync('pnpm', args, { cwd, stdio: 'inherit' });
run('install', '--ignore-scripts', '--no-frozen-lockfile');
run('build');
const metadata = JSON.parse(
  readFileSync(
    join(
      cwd,
      'packages',
      host,
      maintained ? 'lines/26' : '',
      'dist/versions.json',
    ),
    'utf8',
  ),
);
for (const [name, value] of Object.entries(cases[host]!))
  strictEqual(metadata.inputs[name], value);
const snapshot = 'apps/cli/dist/coverage.json';
const diff = JSON.parse(
  execFileSync(
    process.execPath,
    ['apps/cli/dist/bin.js', 'compare', snapshot, resolve(snapshot)],
    { cwd, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 },
  ),
);
console.log(host, metadata.inputs, JSON.stringify(diff, null, 2));
run('test:pack');
