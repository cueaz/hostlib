/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const allowed = new Set([
  'actions/checkout',
  'actions/setup-node',
  'actions/upload-artifact',
  'actions/download-artifact',
  'pnpm/action-setup',
]);

export const pins = (workflow: string) => {
  const result = new Map<string, string>();
  for (const line of workflow.split('\n')) {
    if (!/\buses['"]?\s*:/.test(line) || line.trimStart().startsWith('#'))
      continue;
    if (line.trim() === 'uses: ./.github/workflows/runtime.yaml') continue;
    const [, repo, sha, version] =
      /^ +(?:- )?uses: ([\w-]+\/[\w-]+)@([0-9a-f]{40}) # (v\d+\.\d+\.\d+)$/.exec(
        line,
      ) ?? [];
    if (!repo || !sha || !version || !allowed.has(repo))
      throw new Error(`Unapproved action or pin: ${line}`);
    const id = `${repo}@${version}`;
    if (result.has(id) && result.get(id) !== sha)
      throw new Error(`Conflicting action pins: ${id}`);
    result.set(id, sha);
  }
  if (!result.size) throw new Error('Missing pinned actions');
  return result;
};

export const verifyTags = (
  actions: Map<string, string>,
  lookup: (repo: string, ref: string) => string,
) => {
  for (const [id, sha] of actions) {
    const [repo, version] = id.split('@') as [string, string];
    const ref = `refs/tags/${version}`;
    const refs = new Map(
      lookup(repo, ref)
        .trim()
        .split('\n')
        .map((line) => {
          const [hash, name] = line.split('\t');
          return [name, hash] as const;
        }),
    );
    if ((refs.get(`${ref}^{}`) ?? refs.get(ref)) !== sha)
      throw new Error(`Action tag mismatch: ${id}`);
    console.log(id, sha);
  }
};

if (import.meta.main) {
  const dir = '.github/workflows';
  const contents = readdirSync(dir)
    .filter((file) => /\.ya?ml$/.test(file))
    .map((file) => readFileSync(join(dir, file), 'utf8'))
    .join('\n');
  verifyTags(pins(contents), (repo, ref) =>
    execFileSync(
      'git',
      [
        'ls-remote',
        '--exit-code',
        `https://github.com/${repo}.git`,
        ref,
        `${ref}^{}`,
      ],
      { encoding: 'utf8', timeout: 30000 },
    ),
  );
}
