/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { execFileSync } from 'node:child_process';

const paths = [
  'packages/web/dist',
  'packages/node/dist',
  'packages/workerd/dist',
  'apps/cli/dist',
  'packages/node/lines',
];

const git = (...args: string[]) =>
  execFileSync('git', [...args, '--', ...paths], { encoding: 'utf8' });

switch (process.argv[2] ?? 'check') {
  case 'check': {
    const changes = git('status', '--porcelain=v1', '--untracked-files=all');
    if (changes)
      throw new Error(
        changes +
          'Generated files differ. Run pnpm build and commit the results.',
      );
    break;
  }
  case 'commit':
    git('add', '-A');
    if (git('diff', '--cached', '--name-only'))
      git('commit', '--only', '-m', 'fix: refresh generated host declarations');
    break;
  default:
    throw new Error('Expected check or commit');
}
