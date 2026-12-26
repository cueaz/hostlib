/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import assert from 'node:assert/strict';
import { it } from 'node:test';
import { repository } from './repository.ts';

it('reports generated drift and commits only generated files once', {
  timeout: 30000,
}, () => {
  using repo = repository();
  const { git, write, run } = repo;
  const generated = (mode: string) => run('tools/generated.ts', mode);
  const paths = [
    'apps/cli/dist/index',
    'packages/node/dist/index',
    'packages/web/dist/index',
    'packages/workerd/dist/index',
    'packages/node/lines/index',
  ];
  for (const path of paths) write(path, 'baseline');
  git('add', '.');
  git('commit', '-qm', 'initial');
  generated('check');
  for (const path of [
    'apps/cli/dist/index',
    'packages/node/dist/index',
    'packages/web/dist/new',
    'packages/node/lines/index',
  ]) {
    write(path, 'updated');
    assert.throws(
      () => generated('check'),
      (error: Error) => error.message.includes(path),
    );
  }
  git('rm', '-q', 'packages/workerd/dist/index');
  write('packages/workerd/dist/replacement', 'replacement');
  assert.throws(
    () => generated('check'),
    (error: Error) => error.message.includes('packages/workerd/dist/index'),
  );
  write('package.json', '{}');
  git('add', 'package.json');
  generated('commit');
  generated('check');
  generated('commit');
  assert.strictEqual(git('diff', '--cached', '--name-only'), 'package.json');
  assert.strictEqual(git('rev-list', '--count', 'HEAD'), '2');
});
