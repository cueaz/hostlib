/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { API } from 'typescript/sync';
import { expect, it } from 'vitest';
import { profiles, projectWeb } from '../tools/generator/web.ts';

const project = (source: string) => {
  using api = new API();
  using lease = api.createSourceFile('/input.d.ts', source);
  return projectWeb(lease.sourceFile, profiles.window, 'test');
};

it('indexes merged declarations and overloads once without dropping signatures', () => {
  const input = `interface Window {}
interface X { a: string }
interface X { b: number }
declare function parse(x: string): X;
declare function parse(x: number): X;`;
  const { text, surface } = project(input);
  expect(surface.types).toEqual(['Globals', 'Window', 'X']);
  expect(surface.globals).toEqual(['parse']);
  expect(text).toContain(input);
});

it('rejects foreign modules and reserved names', () => {
  expect(() => project('declare module "x" {}')).toThrow(/Unsupported/);
  expect(() => project('interface Globals {}')).toThrow(/Reserved/);
});
