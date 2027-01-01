/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { deepStrictEqual, match } from 'node:assert';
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
import { catalogRow } from './release/upstream.ts';

// Replay a complete previously committed input tuple. Never mix a DOM
// generator with another revision's IDL or run historical project scripts.
const host = process.argv[2];
if (host !== 'node' && host !== 'web' && host !== 'workerd')
  throw new Error('Expected web, node or workerd');

const previousInputs = (name: 'web' | 'workerd') => {
  const file = `packages/${name}/dist/versions.json`;
  const current = JSON.parse(readFileSync(file, 'utf8')).inputs;
  const git = (...args: string[]) =>
    execFileSync('git', args, { encoding: 'utf8' }).trim();
  for (const sha of git(
    'log',
    '--first-parent',
    '--format=%H',
    '--',
    file,
  ).split('\n')) {
    const { inputs } = JSON.parse(git('show', `${sha}:${file}`));
    if (name === 'workerd' && inputs?.workerd === current.workerd) continue;
    if (inputs && JSON.stringify(current) !== JSON.stringify(inputs))
      return inputs as Record<string, unknown>;
  }
  throw new Error(`No previous ${name} inputs. Fetch the full main history.`);
};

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
if (host === 'node') {
  execFileSync(
    'pnpm',
    ['install', '--ignore-scripts', '--frozen-lockfile', '--ignore-pnpmfile'],
    { cwd, stdio: 'inherit' },
  );
  execFileSync(process.execPath, ['test/lifecycle.ts'], {
    cwd,
    stdio: 'inherit',
  });
} else {
  const inputs = previousInputs(host);
  const file = join(cwd, 'pnpm-workspace.yaml');
  const catalog = readFileSync(file, 'utf8').split('\n');
  const names =
    host === 'workerd'
      ? ['workerd', '@cloudflare/workers-types']
      : Object.keys(
          JSON.parse(readFileSync('tools/dom/package.json', 'utf8'))
            .devDependencies,
        );
  for (const name of names) {
    const index = catalogRow(catalog, name);
    const version = inputs[name];
    if (typeof version !== 'string')
      throw new Error(`Missing previous ${name} version`);
    const generator = name === '@typescript/dom-lib-generator';
    match(version, generator ? /^[0-9a-f]{40}$/ : /^\d+\.\d+\.\d+$/);
    catalog[index] = catalog[index]!.replace(
      generator ? /[0-9a-f]{40}$/ : /\d+\.\d+\.\d+$/,
      version,
    );
  }
  writeFileSync(file, catalog.join('\n'));
  const run = (...args: string[]) =>
    execFileSync('pnpm', args, { cwd, stdio: 'inherit' });
  run(
    'install',
    '--ignore-scripts',
    '--no-frozen-lockfile',
    '--ignore-pnpmfile',
  );
  execFileSync(process.execPath, ['tools/supply.ts'], {
    cwd,
    stdio: 'inherit',
  });
  run('build');
  const metadata = JSON.parse(
    readFileSync(join(cwd, 'packages', host, 'dist/versions.json'), 'utf8'),
  );
  deepStrictEqual(metadata.inputs, inputs);
  const snapshot = 'apps/cli/dist/coverage.json';
  const diff = JSON.parse(
    execFileSync(
      process.execPath,
      ['tools/release/compare.ts', snapshot, resolve(snapshot)],
      { cwd, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 },
    ),
  );
  console.log(host, metadata.inputs, JSON.stringify(diff, null, 2));
  run('test:pack');
}
