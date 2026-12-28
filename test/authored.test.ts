/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempDisposableSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { it } from 'node:test';
import { authoredVersion, classify } from '../tools/release/authored.ts';

it('selects the strongest conventional change within a release line', () => {
  assert.strictEqual(
    classify(['docs: notes', 'test: fixtures', 'ci: jobs']),
    undefined,
  );
  assert.strictEqual(classify(['perf(cli): fast']), 'patch');
  assert.strictEqual(
    classify(['fix: first', 'feat(web): add', 'fix: last']),
    'minor',
  );
  assert.strictEqual(
    classify(['feat: new', 'fix(api)!: incompatible']),
    'major',
  );
  assert.strictEqual(
    classify(['refactor: api\n\nBREAKING CHANGE: removed']),
    'major',
  );
  assert.strictEqual(authoredVersion('cli', '1.2.3', 'major'), '2.0.0');
  assert.strictEqual(authoredVersion('web', '1.2.3', 'minor'), '1.3.0');
  for (const key of ['workerd', 'node', 'node22']) {
    assert.strictEqual(authoredVersion(key, '22.2.1', 'minor'), '22.2.2');
    assert.throws(() => authoredVersion(key, '22.2.1', 'major'), /Review/);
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
  assert.strictEqual(check(), 'undefined');
  commit('app/dist/api.js', 'two', 'fix(cli): change');
  assert.strictEqual(check(), 'patch');
  commit('app/dist/api.js', 'one', 'revert: change');
  assert.strictEqual(check(), 'undefined');
});

it('releases adapter sources and public types independently from the CLI', () => {
  using temporary = mkdtempDisposableSync(
    join(tmpdir(), 'hostlib-plugin-history-'),
  );
  const cwd = temporary.path;
  const git = (...args: string[]) => execFileSync('git', args, { cwd });
  git('init', '-q');
  const commit = (file: string, message: string) => {
    const path = join(cwd, 'packages/unplugin', file);
    mkdirSync(join(path, '..'), { recursive: true });
    writeFileSync(path, message);
    git('add', '.');
    git(
      '-c',
      'user.name=test',
      '-c',
      'user.email=test@example.invalid',
      '-c',
      'commit.gpgsign=false',
      'commit',
      '-qm',
      message,
    );
  };
  commit('src/index.ts', 'feat: initial');
  git('tag', 'unplugin-v0.1.0');
  const check = () =>
    execFileSync(
      process.execPath,
      [
        '--input-type=module',
        '-e',
        `import {changedSince} from ${JSON.stringify(resolve('tools/release/authored.ts'))}; console.log(changedSince('packages/unplugin','unplugin-v0.1.0'))`,
      ],
      { cwd, encoding: 'utf8' },
    ).trim();
  commit('test/pack.ts', 'fix: test only');
  assert.equal(check(), 'undefined');
  commit('types/vite.d.ts', 'fix: correct options');
  assert.equal(check(), 'patch');
  commit('src/rollup.ts', 'feat: expose adapter');
  assert.equal(check(), 'minor');
  assert.equal(authoredVersion('unplugin', '0.1.0', 'minor'), '0.1.1');
});

it('keeps prerelease lines below 1.0 even with explicit breaking intent', () => {
  for (const key of ['web', 'cli', 'unplugin']) {
    for (const message of [
      'feat!: new api',
      'fix(web)!: remove api',
      'feat: fields\n\nBREAKING CHANGE: remove name',
    ]) {
      assert.equal(
        authoredVersion(key, '0.99.999', classify([message])!),
        '0.100.0',
      );
    }
    assert.equal(authoredVersion(key, '0.1.0', 'minor'), '0.1.1');
    assert.equal(authoredVersion(key, '0.1.1', 'patch'), '0.1.2');
  }
});
