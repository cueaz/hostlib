/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { strictEqual } from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { join } from 'node:path';
import { validateIndex } from './validate.ts';

const git = (...args: string[]) =>
  execFileSync('git', args, { encoding: 'utf8' }).trim();
const remote = (...args: string[]) =>
  git(
    '-c',
    'credential.helper=',
    '-c',
    'credential.helper=!gh auth git-credential',
    ...args,
  );
const env = process.env;
const head = () => git('rev-parse', 'HEAD');
const ref = 'refs/heads/main';
strictEqual(head(), env.GITHUB_SHA);
strictEqual(
  remote('ls-remote', '--exit-code', 'origin', ref),
  `${head()}\t${ref}`,
  'Main moved',
);
if (env.CHANGED === 'true') {
  // Keep the trusted checkout untouched, including package metadata and hooks.
  git('apply', '--cached', join(env.RUNNER_TEMP!, 'candidates/sync.patch'));
  validateIndex();
  git('commit', '-m', 'fix: synchronize verified host contracts');
  remote('push', 'origin', `HEAD:${ref}`);
} else strictEqual(env.CHANGED, 'false');
appendFileSync(env.GITHUB_OUTPUT!, `sha=${head()}\n`);
