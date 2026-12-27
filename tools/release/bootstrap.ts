/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { deepStrictEqual } from 'node:assert';
import { execFileSync } from 'node:child_process';
import {
  mkdirSync,
  mkdtempDisposableSync,
  readdirSync,
  readFileSync,
  renameSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { read, write } from './upstream.ts';

// Prepare the first-publish candidates from already tested archives.
// No lifecycle hooks or new dependencies are introduced by this step.
const source = resolve(process.argv[2] ?? 'dist/artifacts');
const dest = join(source, 'bootstrap');
mkdirSync(dest, { recursive: true });
for (const key of ['node', 'web', 'workerd', 'cli', 'unplugin']) {
  using tmp = mkdtempDisposableSync(join(tmpdir(), 'hostlib-bootstrap-'));
  const unpack = (archive: string, dir: string) => {
    mkdirSync(dir);
    execFileSync('tar', ['-xzf', archive, '--strip-components=1', '-C', dir]);
  };
  const cwd = join(tmp.path, 'original');
  unpack(join(source, `${key}.tgz`), cwd);
  const file = join(cwd, 'package.json');
  const pkg = read(file);
  deepStrictEqual(pkg.name, key === 'cli' ? 'hostlib' : `@hostlib/${key}`);
  deepStrictEqual(pkg.scripts, undefined);
  pkg.version += '-rc.0';
  write(file, pkg);
  if (key !== 'cli' && key !== 'unplugin') {
    const metadata = join(cwd, 'dist/versions.json');
    write(metadata, { ...read(metadata), version: pkg.version });
  }
  execFileSync('pnpm', ['pack', '--pack-destination', tmp.path], { cwd });
  const tarball = join(dest, `${key}.tgz`);
  renameSync(
    join(
      tmp.path,
      `${pkg.name.replace('@', '').replace('/', '-')}-${pkg.version}.tgz`,
    ),
    tarball,
  );
  const check = join(tmp.path, 'check');
  unpack(tarball, check);
  const files = (root: string) =>
    readdirSync(root, { recursive: true, withFileTypes: true })
      .filter((f) => f.isFile())
      .map((f) => join(f.parentPath, f.name).slice(root.length))
      .sort();
  deepStrictEqual(files(check), files(cwd));
  deepStrictEqual(read(join(check, 'package.json')), pkg);
  for (const path of files(cwd))
    if (path !== '/package.json')
      deepStrictEqual(
        readFileSync(join(cwd, path)),
        readFileSync(join(check, path)),
      );
}
