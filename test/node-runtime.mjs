/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { deepStrictEqual, ok, rejects, strictEqual } from 'node:assert';
import { readdirSync } from 'node:fs';
import { isBuiltin } from 'node:module';

const prefix = process.argv[2] ?? '';
const directory = new URL(
  './',
  import.meta.resolve(`@hostlib/node/${prefix}globals`),
);
const names = readdirSync(directory, { recursive: true })
  .filter(
    (file) =>
      file.endsWith('.js') && file !== 'globals.js' && !/^v\d+[\\/]/.test(file),
  )
  .map((file) => file.slice(0, -3).replaceAll('\\', '/'))
  .sort();

ok(names.length);
let count = 0;
const unavailable = [];
for (const name of names) {
  const id = `node:${name}`;
  const path = `@hostlib/node/${prefix}${name}`;
  if (!isBuiltin(id)) {
    const error = { code: 'ERR_UNKNOWN_BUILTIN_MODULE' };
    await rejects(import(id), error);
    await rejects(import(path), error);
    unavailable.push(id);
    continue;
  }
  const native = await import(id);
  const actual = await import(path);
  deepStrictEqual(Object.keys(actual), Object.keys(native), name);
  for (const key of Object.keys(native)) {
    strictEqual(actual[key], native[key], `${name}#${key}`);
    count++;
  }
}
console.log({
  version: process.version,
  modules: names.length - unavailable.length,
  exports: count,
  unavailable,
});
