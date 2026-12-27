/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import assert from 'node:assert/strict';
import { mkdtempDisposableSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { it } from 'node:test';
import { API } from 'typescript/sync';
import { resolveExport } from '../tools/generator/exports.ts';
import { type Output, stageProjection } from '../tools/generator/projection.ts';

it('respects private subtrees and selects the most specific public export', () => {
  const nested = { types: './dist/api/*.d.ts', default: './dist/api/*.js' };
  const exact = { types: './dist/main.d.ts', default: './dist/main.js' };
  const exports = {
    './*': { types: './dist/*.d.cts', default: './dist/*.js' },
    './api/*': nested,
    './api/main': exact,
    './api/private/*': null,
    './api/blocked': null,
  };
  assert.deepEqual(resolveExport(exports, './api/main'), exact);
  assert.deepEqual(resolveExport(exports, './api/new/path'), {
    types: './dist/api/new/path.d.ts',
    default: './dist/api/new/path.js',
  });
  for (const key of ['./api/private/code', './api/blocked', './../outside'])
    assert.throws(() => resolveExport(exports, key));
});

const output = (name: string): Output => ({
  entry: {
    path: `web/globals/${name}`,
    original: '',
    text: 'export {};',
    inventory: {},
    surface: {
      source: name,
      types: [],
      exports: [],
      aliases: {},
      globalTargets: {},
      declarations: {},
    },
  },
  js: `dist/${name}.js`,
  types: `dist/${name}.d.ts`,
});

it('rejects conflicting shared files and unsafe paths before writing', () => {
  using api = new API();
  using dir = mkdtempDisposableSync(join(tmpdir(), 'hostlib-projection-'));
  const first = output('first');
  const second = output('second');
  first.entry.support = new Map([['environment.d.ts', 'A']]);
  second.entry.support = new Map([['environment.d.ts', 'B']]);
  for (const pair of [
    [first, second],
    [second, first],
  ])
    assert.throws(
      () => stageProjection(api, dir.path, pair),
      /Conflicting output/,
    );
  for (const file of ['../other', '/absolute', '..\\other', 'C:/other']) {
    first.entry.support = new Map([[file, 'A']]);
    assert.throws(
      () => stageProjection(api, dir.path, [first]),
      /Invalid output path/,
    );
  }
  assert.deepEqual(readdirSync(dir.path), []);
});

it('requires complete inventories and unique profiles for local generation too', () => {
  using api = new API();
  using dir = mkdtempDisposableSync(join(tmpdir(), 'hostlib-index-'));
  const item = output('duplicate');
  assert.throws(
    () => stageProjection(api, dir.path, [item, item]),
    /Duplicate profile/,
  );
  delete item.entry.inventory;
  assert.throws(
    () => stageProjection(api, dir.path, [item]),
    /Missing inventory/,
  );
  assert.deepEqual(readdirSync(dir.path), []);
});
