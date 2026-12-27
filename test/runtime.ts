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
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { isBuiltin } from 'node:module';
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
// Only enable a feature when this binary advertises its flag and the
// corresponding packaged built-in is unavailable without it.
const flags = readdirSync(join(dir, 'dist'), {
  recursive: true,
  encoding: 'utf8',
})
  .filter((file) => file.endsWith('.js'))
  .map((file) => file.slice(0, -3))
  .filter(
    (name) => !isBuiltin(`node:${name}`) && /^[a-z][a-z0-9_/-]*$/.test(name),
  )
  .map(
    (name) =>
      `--experimental-${name.replaceAll('/', '-').replaceAll('_', '-')}`,
  )
  .filter((flag) => process.allowedNodeEnvironmentFlags.has(flag));
console.log('Runtime flags', flags);
execFileSync(process.execPath, [...flags, 'node-runtime.ts'], {
  cwd,
  stdio: 'inherit',
});
