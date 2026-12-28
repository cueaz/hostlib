/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { spawnSync } from 'node:child_process';
import { mkdtempDisposableSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Hosted Linux runners create the namespace, then irreversibly drop privileges
// before starting Node. Only the launcher runs with elevated permissions.
const args = process.argv.slice(2);
const hosted = process.env.HOSTLIB_ISOLATE === '1';
using home = mkdtempDisposableSync(join(tmpdir(), 'hostlib-offline-'));
const { PATH, HOSTLIB_CANDIDATES } = process.env;

const result = hosted
  ? spawnSync(
      '/usr/bin/sudo',
      [
        '-n',
        '/usr/bin/unshare',
        '--net',
        '--',
        '/usr/bin/setpriv',
        `--reuid=${process.getuid!()}`,
        `--regid=${process.getgid!()}`,
        '--clear-groups',
        '--no-new-privs',
        '--bounding-set=-all',
        '/usr/bin/env',
        '-i',
        `PATH=${PATH}`,
        `HOME=${home.path}`,
        'LANG=C.UTF-8',
        'CI=true',
        'HOSTLIB_OFFLINE=1',
        ...(HOSTLIB_CANDIDATES
          ? [`HOSTLIB_CANDIDATES=${HOSTLIB_CANDIDATES}`]
          : []),
        process.execPath,
        ...args,
      ],
      { stdio: 'inherit' },
    )
  : spawnSync(process.execPath, args, { stdio: 'inherit' });
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
