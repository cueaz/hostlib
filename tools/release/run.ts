/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { pending, synchronize } from './plan.ts';
import { nodeVersions, read } from './upstream.ts';

const tags = new Set(
  execFileSync('git', ['tag', '--list'], { encoding: 'utf8' }).split('\n'),
);
const mode = process.argv[2] ?? 'retry';
const waiting = pending(tags);
const changed =
  mode !== 'verify' &&
  mode !== 'retry' &&
  !waiting.length &&
  (await synchronize(mode));
const plan = changed ? pending(tags) : waiting;
const lines = [
  ...Object.keys(read(nodeVersions)),
  read('packages/node/package.json').version.split('.')[0],
];
const result = { changed, plan, lines };
console.log(result);
if (process.env.GITHUB_OUTPUT)
  for (const [name, value] of Object.entries(result))
    appendFileSync(
      process.env.GITHUB_OUTPUT,
      `${name}=${JSON.stringify(value)}\n`,
    );
