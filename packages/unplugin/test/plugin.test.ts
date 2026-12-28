/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import assert from 'node:assert/strict';
import { mkdirSync, mkdtempDisposableSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { hostlib } from '../src/index.ts';

const specifier = '@hostlib/web/globals/window';
const statement = `import {globals as page} from '${specifier}';`;
const id = join(import.meta.dirname, 'route.tsx');
const plugin = hostlib.rollup();

const rewrite = (code: string, file = id) => plugin.transform(code, file);

test('changes only the module specifier and preserves source positions', () => {
  const code = `import {globals as page, type Globals} from '${specifier}';
 const globalThis = null;
 const object = {page};
 export const View = (page: Globals) => <div>{page.document.title}</div>;`;
  const result = rewrite(code);
  assert.equal(
    result.code.replace(/"virtual-hostlib-\w+.js"/, `'${specifier}'`),
    code,
  );
  assert.deepEqual(result.map.sourcesContent, [code]);
  assert.ok(result.map.mappings.length);
  assert.equal(rewrite(result.code), null);
  assert.equal(rewrite(code).code, result.code);
  assert.notEqual(rewrite(code, `${id}x.tsx`).code, result.code);
});

test('preserves unsupported imports, inputs and loaders', () => {
  for (const code of [
    `import type { Globals } from '${specifier}'`,
    `import * as ns from '${specifier}'`,
    `import '${specifier}'`,
    `import { globals, other } from '${specifier}'`,
    `export {globals} from '${specifier}'`,
    `import('${specifier}')`,
    `// ${statement}`,
    JSON.stringify(statement),
    `${statement}???`,
    statement.replace(specifier, '@hostlib/node/fs'),
    statement.replace(specifier, '@hostlib/web/globals/missing'),
  ])
    assert.equal(rewrite(code), null, code);
  for (const file of [
    `${id}?raw`,
    `${id}.vue`,
    `\0${id}`,
    join(id, 'node_modules', 'vendor.js'),
  ])
    assert.equal(rewrite(statement, file) ?? null, null);
});

test('dry run and custom resolution veto leave imports intact', () => {
  const reasons: string[] = [];
  for (const include of [true, false]) {
    const probe = hostlib.rollup({
      include: () => include,
      dryRun: true,
      onDecision: ({ reason }: { reason: string }) => reasons.push(reason),
    });
    assert.equal(probe.transform(statement, id), null);
  }
  assert.deepEqual(reasons, ['eligible', 'excluded']);
});

test('a different implementation must keep its side effects', () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), 'hostlib-runtime-'));
  const path = join(dir.path, 'node_modules/@hostlib/web/globals');
  mkdirSync(path, { recursive: true });
  writeFileSync(
    join(path, 'window.js'),
    'sideEffect(); export const globals=globalThis;',
  );
  assert.equal(rewrite(statement, join(dir.path, 'test.js')), null);
});

test('a cycle may read an import before the importer body runs', async () => {
  using dir = mkdtempDisposableSync(join(import.meta.dirname, 'cycle-'));
  const file = join(dir.path, 'app.mjs');
  const code = rewrite(
    `${statement}import './reader.mjs'; const globalThis=null; export function read(){return {page}}`,
    file,
  ).code;
  const leaf = code.match(/virtual-hostlib-\w+.js/)[0];
  assert.equal(plugin.resolveId(leaf), leaf);
  writeFileSync(join(dir.path, 'leaf.mjs'), plugin.load(leaf));
  writeFileSync(file, code.replace(leaf, './leaf.mjs'));
  writeFileSync(
    join(dir.path, 'reader.mjs'),
    "import {read} from './app.mjs'; if(read().page!==globalThis) throw Error('incorrect realm')",
  );
  assert.equal((await import(file)).read().page, globalThis);
});

test('handles all host globals without touching native exports', () => {
  for (const name of [
    'node/globals',
    'workerd/globals',
    'web/globals/dedicated-worker',
    'web/globals/window',
  ]) {
    const code = statement.replace(specifier, `@hostlib/${name}`);
    const output = rewrite(code);
    assert.match(output.code, /virtual-hostlib-/);
    assert.ok(output.map.mappings);
  }
  for (const name of ['node/fs', 'workerd/workers']) {
    assert.equal(
      rewrite(statement.replace(specifier, `@hostlib/${name}`)),
      null,
    );
  }
});

test('profile ids are stable for repeated imports and distinct across hosts', () => {
  const code =
    statement +
    statement.replace('page', 'other') +
    statement.replace('page', 'worker').replace('window', 'dedicated-worker');
  const [first, second, third] = rewrite(code).code.match(
    /virtual-hostlib-\w+.js/g,
  );
  assert.equal(first, second);
  assert.notEqual(first, third);
});
