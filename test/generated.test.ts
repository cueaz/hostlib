/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { expect, it } from 'vitest';
import { repository } from './repository.ts';

it('reports generated drift and commits only generated files once', () => {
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
    expect(() => generated('check')).toThrow(path);
  }
  git('rm', '-q', 'packages/workerd/dist/index');
  write('packages/workerd/dist/replacement', 'replacement');
  expect(() => generated('check')).toThrow('packages/workerd/dist/index');
  write('package.json', '{}');
  git('add', 'package.json');
  generated('commit');
  generated('check');
  generated('commit');
  expect(git('diff', '--cached', '--name-only')).toBe('package.json');
  expect(git('rev-list', '--count', 'HEAD')).toBe('2');
}, 30000);
