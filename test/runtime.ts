/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { match, strictEqual } from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';

const major = process.env.MAJOR!;
match(major, /^\d+$/);
strictEqual(process.versions.node.split('.')[0], major);
const cwd = join(process.env.RUNNER_TEMP!, 'candidates');
const line = `node${major}.tgz`;
const dir = join(cwd, 'node_modules/@hostlib/node');
mkdirSync(dir, { recursive: true });
execFileSync(
  'tar',
  [
    '-xzf',
    existsSync(join(cwd, line)) ? line : 'node.tgz',
    '--strip-components=1',
    '-C',
    dir,
  ],
  { cwd },
);
strictEqual(
  JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')).version.split(
    '.',
  )[0],
  major,
);
copyFileSync('test/node-runtime.ts', join(cwd, 'node-runtime.ts'));
writeFileSync(join(cwd, 'package.json'), '{"type":"module"}');
const flags =
  major === '26'
    ? ['--experimental-ffi', '--experimental-stream-iter', '--experimental-vfs']
    : [];
execFileSync(process.execPath, [...flags, 'node-runtime.ts'], {
  cwd,
  stdio: 'inherit',
});
