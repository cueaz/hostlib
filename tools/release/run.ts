/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { authored } from './authored.ts';
import { pending, releaseBatch, synchronize } from './plan.ts';
import { nodeVersions, read } from './upstream.ts';

const tags = new Set(
  execFileSync('git', ['tag', '--list'], { encoding: 'utf8' }).split('\n'),
);

const mode = process.argv[2] ?? 'retry';
if (
  !['verify', 'attest', 'retry', 'authored', 'node', 'web', 'workerd'].includes(
    mode,
  )
)
  throw new Error('Unknown release mode');
const initial = pending(tags);
const waiting = releaseBatch(initial, mode);
const hostRun = ['node', 'web', 'workerd'].includes(mode);

const canAuthor =
  (hostRun || mode === 'authored') &&
  initial.every((item) => item.key === 'unplugin' && item.bootstrap);

const manual = canAuthor && authored(tags);

const changed =
  manual || (hostRun && !waiting.length && (await synchronize(mode)));

const plan = changed
  ? releaseBatch(pending(tags), manual ? 'authored' : mode)
  : waiting;

const lines = [
  ...Object.keys(read(nodeVersions)),
  read('packages/node/package.json').version.split('.')[0],
];

const result = {
  changed,
  plan,
  lines,
  runtime: mode === 'attest' || mode === 'verify' || mode === 'node',
};
console.log(result);
if (process.env.GITHUB_STEP_SUMMARY)
  appendFileSync(
    process.env.GITHUB_STEP_SUMMARY,
    [
      `### Release plan for ${mode}`,
      mode === 'attest'
        ? 'Sign the tested main tree. Publishing is disabled.'
        : mode === 'verify'
          ? 'Verification only. Publishing is disabled.'
          : plan.length
            ? 'Pending publication after validation.'
            : 'No eligible changes. No packages will be published.',
      ...plan.map((item) => `- ${item.name}@${item.version} (${item.distTag})`),
      '',
    ].join('\n'),
  );
if (process.env.GITHUB_OUTPUT)
  for (const [name, value] of Object.entries(result))
    appendFileSync(
      process.env.GITHUB_OUTPUT,
      `${name}=${JSON.stringify(value)}\n`,
    );
