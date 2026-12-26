/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempDisposableSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { expect, it } from 'vitest';
import { authoredVersion, classify } from '../tools/release/authored.ts';

it('selects the strongest conventional change within a release line', () => {
  expect(
    classify(['docs: notes', 'test: fixtures', 'ci: jobs']),
  ).toBeUndefined();
  expect(classify(['perf(cli): fast'])).toBe('patch');
  expect(classify(['fix: first', 'feat(web): add', 'fix: last'])).toBe('minor');
  expect(classify(['feat: new', 'fix(api)!: incompatible'])).toBe('major');
  expect(classify(['refactor: api\n\nBREAKING CHANGE: removed'])).toBe('major');
  expect(authoredVersion('cli', '1.2.3', 'major')).toBe('2.0.0');
  expect(authoredVersion('web', '1.2.3', 'minor')).toBe('1.3.0');
  for (const key of ['workerd', 'node', 'node22']) {
    expect(authoredVersion(key, '22.2.1', 'minor')).toBe('22.2.2');
    expect(() => authoredVersion(key, '22.2.1', 'major')).toThrow(/Review/);
  }
});
it('scopes changes to the published tree and ignores reverted output', () => {
  using tmp = mkdtempDisposableSync(join(tmpdir(), 'authored-'));
  const cwd = tmp.path;
  const git = (...args: string[]) => execFileSync('git', args, { cwd });
  git('init', '-q');
  for (const [key, value] of [
    ['user.name', 'test'],
    ['user.email', 'test@example.invalid'],
    ['commit.gpgSign', 'false'],
    ['tag.gpgSign', 'false'],
    ['core.hooksPath', '/dev/null'],
  ] as const)
    git('config', key, value);
  const commit = (path: string, value: string, message: string) => {
    writeFileSync(join(cwd, path), value);
    git('add', '.');
    git('commit', '-qm', message);
  };
  mkdirSync(join(cwd, 'app/dist'), { recursive: true });
  commit('app/dist/api.js', 'one', 'feat: baseline');
  git('tag', 'v1');
  const check = () =>
    execFileSync(
      process.execPath,
      [
        '--input-type=module',
        '-e',
        `import {changedSince} from ${JSON.stringify(resolve('tools/release/authored.ts'))}; console.log(changedSince('app','v1'))`,
      ],
      { cwd, encoding: 'utf8' },
    ).trim();
  commit('app/dist/coverage.json', '{}', 'feat: internal');
  commit('other', 'two', 'feat!: elsewhere');
  expect(check()).toBe('undefined');
  commit('app/dist/api.js', 'two', 'fix(cli): change');
  expect(check()).toBe('patch');
  commit('app/dist/api.js', 'one', 'revert: change');
  expect(check()).toBe('undefined');
});
