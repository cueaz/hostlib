/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { API } from 'typescript/sync';
import { expect, it } from 'vitest';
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
  expect(output).toContain('["DedicatedWorker", "Worker"]');
  expect(output).toContain("['SharedWorker', 'Worker']");
  expect(output.match(/futureOption: true/g)).toHaveLength(2);
  expect(registerDedicatedWorker(api, output)).toBe(output);
  expect(() => registerDedicatedWorker(api, 'emitChanged();')).toThrow(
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
  expect(result.namespace).toBe('FutureWorkers');
  expect([...result.types]).toEqual([
    'export type Pipeline<T> = Workers.Pipeline<T>;',
  ]);
  expect([...result.native]).toEqual(['connect']);
  expect(result.isolated).not.toContain('declare module');
  expect(result.isolated.split('\n')).toHaveLength(source.split('\n').length);
  expect(() =>
    readWorkers(api, source.replace('export =', 'export default')),
  ).toThrow(/export assignment/);
  expect(() =>
    readWorkers(
      api,
      source.replace(
        'export function connect():Pipeline<string>;',
        'export enum Mode { First }',
      ),
    ),
  ).toThrow(/Unsupported/);
});
