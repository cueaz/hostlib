/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import assert from 'node:assert/strict';
import { Buffer as NativeBuffer } from 'node:buffer';
import { spawnSync } from 'node:child_process';
import { readFile as nativeReadFile } from 'node:fs/promises';
import { test } from 'node:test';
import manifest from 'hostlib/manifest.json' with { type: 'json' };
import { Buffer } from 'hostlib/node/buffer';
import { readFile } from 'hostlib/node/fs/promises';
import { globals as node } from 'hostlib/node/globals';
import { webSurface } from '../src/surface.ts';

test('native values retain identity across access paths', async () => {
  assert.equal(node.Buffer, Buffer);
  assert.equal(Buffer, NativeBuffer);
  assert.equal(readFile, nativeReadFile);
  assert.equal(
    (await readFile('package.json')).toString(),
    await readFile('package.json', 'utf8'),
  );
  await assert.rejects(readFile('package.json/nonexistent'), {
    code: 'ENOTDIR',
  });
});

test('each module exports exactly its advertised values', async () => {
  for (const [path, api] of Object.entries(manifest)) {
    const module = await import(`hostlib/${path}`);
    assert.deepEqual(Object.keys(module), api.exports ?? ['globals']);
    if (api.globals) assert.equal(module.globals, globalThis);
  }
});

test('declarations merge without losing overloads or leaking values', () => {
  const source = `interface DedicatedWorkerGlobalScope {}
interface X { a: string }
interface X { b: number }
declare function parse(x: string): X;
declare function parse(x: number): X;`;
  const result = webSurface('input.d.ts', source);
  assert.deepEqual(result.types, ['DedicatedWorkerGlobalScope', 'X']);
  assert.deepEqual(result.globals, ['parse']);
  assert.ok(result.declarations.includes(source));
  assert.throws(
    () => webSurface('input.d.ts', 'declare module "x" {}'),
    /Unsupported/,
  );
  assert.throws(
    () => webSurface('input.d.ts', 'interface Globals {}'),
    /Reserved/,
  );
});

function cli(...args) {
  return spawnSync(process.execPath, ['bin/hostlib.js', ...args], {
    encoding: 'utf8',
  });
}

test('discover aliases and compare profiles from the generated manifest', () => {
  const found = cli('find', 'Buffer');
  assert.equal(found.status, 0);
  assert.match(found.stdout, /hostlib\/node\/globals {2}globals.Buffer/);
  assert.match(found.stdout, /hostlib\/node\/buffer {2}export Buffer/);
  const diff = cli('diff', 'web/window', 'web/worker');
  assert.match(diff.stdout, /^- document$/m);
  assert.doesNotMatch(diff.stdout, /^[+-] fetch$/m);
  assert.equal(cli('diff', 'web/window', 'unknown').status, 1);
});
