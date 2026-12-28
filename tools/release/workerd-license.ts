/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { deepStrictEqual } from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempDisposableSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const { version } = JSON.parse(
  readFileSync('node_modules/workerd/package.json', 'utf8'),
);
if (typeof version !== 'string' || !/^\d+\.\d{8}\.\d+$/.test(version))
  throw new Error('Invalid workerd version');
// Read the pinned tag without checking out or running any upstream code.
using repo = mkdtempDisposableSync(join(tmpdir(), 'hostlib-license-'));

const git = (...args: string[]) =>
  execFileSync('git', args, { cwd: repo.path });

git('init', '--bare', '-q');
git('remote', 'add', 'origin', 'https://github.com/cloudflare/workerd.git');
git(
  'fetch',
  '--quiet',
  '--depth=1',
  '--filter=blob:none',
  'origin',
  `refs/tags/v${version}`,
);
deepStrictEqual(
  git('ls-tree', '-z', '--name-only', 'FETCH_HEAD')
    .toString()
    .split('\0')
    .filter((name) =>
      /^(licen[cs]e|notice|copying|copyright|third[-_]?party)/i.test(name),
    ),
  ['LICENSE'],
);
deepStrictEqual(
  git('show', 'FETCH_HEAD:LICENSE'),
  readFileSync('third_party/workerd/LICENSE'),
);
