/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { deepStrictEqual, match, ok } from 'node:assert';
import { execFileSync } from 'node:child_process';
import {
  copyFileSync,
  mkdtempDisposableSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const packages = ['web', 'node', 'cli'];
const files = (dir: string) =>
  readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((file) => file.isFile())
    .map((file) => join(file.parentPath, file.name))
    .sort();
const snapshot = () =>
  new Map(
    packages
      .flatMap((name) => files(`packages/${name}/dist`))
      .map((file) => [file, readFileSync(file)]),
  );
const compare = (baseline: Map<string, Buffer>) => {
  const current = snapshot();
  deepStrictEqual([...current.keys()], [...baseline.keys()]);
  for (const [file, contents] of current)
    ok(contents.equals(baseline.get(file)!), `Unstable output: ${file}`);
};
const build = () =>
  execFileSync(process.execPath, ['tools/generator/index.ts'], {
    stdio: 'inherit',
  });
build();
const baseline = snapshot();
build();
compare(baseline);

using consumer = mkdtempDisposableSync(join(tmpdir(), 'hostlib-consumer-'));
const cwd = consumer.path;
for (const name of packages) {
  execFileSync(
    'pnpm',
    ['--filter', `@hostlib/${name}`, 'pack', '--pack-destination', cwd],
    { stdio: 'inherit' },
  );
}
compare(baseline);

writeFileSync(join(cwd, 'package.json'), '{"private":true,"type":"module"}');
const archives = readdirSync(cwd)
  .filter((file) => file.endsWith('.tgz'))
  .map((file) => join(cwd, file));
deepStrictEqual(archives.length, packages.length);
const env = { ...process.env };
delete env.npm_config_manage_package_manager_versions;
execFileSync(
  'npm',
  [
    'install',
    '--offline',
    '--ignore-scripts',
    '--no-audit',
    '--no-fund',
    '--cache',
    join(cwd, 'cache'),
    ...archives,
  ],
  { cwd, env, stdio: 'inherit' },
);
for (const name of packages) {
  const dir = join(cwd, 'node_modules/@hostlib', name);
  const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
  for (const key of ['scripts', 'dependencies', 'devDependencies'])
    ok(!Object.hasOwn(pkg, key), `${name} leaked ${key}`);
  const expected = [
    'LICENSE',
    'package.json',
    ...(name === 'cli' ? ['bin.js'] : []),
    ...files(`packages/${name}/dist`).map((file) =>
      file.slice(`packages/${name}/`.length),
    ),
  ];
  deepStrictEqual(
    files(dir).map((file) => file.slice(dir.length + 1)),
    expected.sort(),
  );
}

for (const profile of ['isolated', 'dom']) {
  const file = join(cwd, `${profile}.mts`);
  copyFileSync(`test/${profile}/consumer.ts`, file);
  for (const mode of ['nodenext', 'preserve']) {
    execFileSync(
      'tsc',
      [
        '--ignoreConfig',
        '--strict',
        '--target',
        'es2024',
        '--lib',
        profile === 'dom' ? 'es2024,dom' : 'es2024',
        '--module',
        mode,
        '--skipLibCheck',
        'false',
        '--noEmit',
        file,
      ],
      { cwd, stdio: 'inherit' },
    );
  }
}

match(
  execFileSync(
    join(cwd, 'node_modules/.bin/hostlib'),
    ['explain', 'node/fs/promises', 'readFile'],
    { cwd, encoding: 'utf8' },
  ),
  /node\/buffer#Buffer/,
);
execFileSync(
  process.execPath,
  [
    '--input-type=module',
    '-e',
    `
  import { strictEqual } from 'node:assert';
  import { readFile as native } from 'node:fs/promises';
  import { readFile } from '@hostlib/node/fs/promises';
  import { Buffer } from '@hostlib/node/buffer';
  import { globals } from '@hostlib/node/globals';
  import { globals as page } from '@hostlib/web/window';
  import { globals as worker } from '@hostlib/web/worker';
  strictEqual(globals.Buffer, Buffer);
  strictEqual(readFile, native);
  strictEqual(page, globalThis);
  strictEqual(worker, globalThis);
`,
  ],
  { cwd, stdio: 'inherit' },
);
