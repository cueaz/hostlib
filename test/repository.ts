/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempDisposableSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

export const repository = () => {
  const temp = mkdtempDisposableSync(join(tmpdir(), 'hostlib-repo-'));
  const cwd = temp.path;
  const git = (...args: string[]) =>
    execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
  const run = (script: string, ...args: string[]) =>
    execFileSync(process.execPath, [resolve(script), ...args], {
      cwd,
      stdio: 'pipe',
    });
  const write = (path: string, data: string) => {
    const file = join(cwd, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, data);
  };
  git('init', '-q');
  for (const [key, value] of Object.entries({
    'user.name': 'test',
    'user.email': 'test@example.invalid',
    'commit.gpgsign': 'false',
    'tag.gpgsign': 'false',
    'core.hooksPath': join(cwd, '.git/no-hooks'),
  }))
    git('config', key, value);
  return {
    git,
    write,
    run,
    cwd,
    [Symbol.dispose]: () => temp[Symbol.dispose](),
  };
};
