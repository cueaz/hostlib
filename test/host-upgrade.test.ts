/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import assert from 'node:assert/strict';
import { it } from 'node:test';
import { API } from 'typescript/sync';
import { registerDedicatedWorker } from '../tools/dom/generate.ts';
import { readWorkers } from '../tools/generator/workerd.ts';

it('preserves upstream worker options across formatting and ordering changes', () => {
  using api = new API();
  const source = `async function emit(){
    await emitFlavor(input, known, {
      'global': ['SharedWorker', 'Worker'],
      futureOption: true,
      name: 'sharedworker',
    });
  }`;
  const output = registerDedicatedWorker(api, source);
  assert.ok(output.includes('["DedicatedWorker", "Worker"]'));
  assert.ok(output.includes("['SharedWorker', 'Worker']"));
  assert.strictEqual(output.match(/futureOption: true/g)?.length, 2);
  assert.strictEqual(registerDedicatedWorker(api, output), output);
  assert.throws(
    () => registerDedicatedWorker(api, 'emitChanged();'),
    /registration/,
  );
});

it('follows Cloudflare namespace renames and preserves newly declared interfaces', () => {
  using api = new API();
  const source = `
declare module 'cloudflare:workers' { export = FutureWorkers; }
declare namespace FutureWorkers {
  export interface Pipeline<T> { send(value:T):void }
  export interface Pipeline<T> { close():void }
  export function connect():Pipeline<string>;
}
`;
  const result = readWorkers(api, source);
  assert.strictEqual(result.namespace, 'FutureWorkers');
  assert.deepStrictEqual(
    [...result.types],
    ['export type Pipeline<T> = Workers.Pipeline<T>;'],
  );
  assert.deepStrictEqual([...result.native], ['connect']);
  assert.ok(!result.isolated.includes('declare module'));
  assert.strictEqual(
    result.isolated.split('\n')?.length,
    source.split('\n').length,
  );
  assert.throws(
    () => readWorkers(api, source.replace('export =', 'export default')),
    /export assignment/,
  );
  assert.throws(
    () =>
      readWorkers(
        api,
        source.replace(
          'export function connect():Pipeline<string>;',
          'export enum Mode { First }',
        ),
      ),
    /Unsupported/,
  );
});
