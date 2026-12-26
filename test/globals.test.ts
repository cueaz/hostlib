/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { mkdtempDisposableSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { it } from 'node:test';
import { API } from 'typescript/sync';
import { options, validate } from '../tools/generator/program.ts';

it('selects the consumer ES library without inheriting ambient host names', {
  timeout: 60000,
}, () => {
  using api = new API();
  using dir = mkdtempDisposableSync(join(process.cwd(), '.globals-'));
  for (const lib of [
    'es2020',
    'es2021',
    'es2022',
    'es2023',
    'es2024',
    'es2025',
    'esnext',
  ]) {
    const root = join(dir.path, `${lib}.mts`);
    const since = (version: string) =>
      lib < version
        ? '// @ts-expect-error absent from the selected ES library'
        : '';
    writeFileSync(
      root,
      `
import {globals,type Globals} from '@hostlib/web/globals/worker';
// @ts-expect-error The host contract has a single public name.
import type {GlobalThis} from '@hostlib/web/globals/worker';
const narrowed = globalThis as Globals;
const same:typeof globals=narrowed;
same.Promise.resolve(same.JSON.stringify(same.Array.isArray([])));
${since('es2021')}
new globals.WeakRef({});
${since('es2022')}
globals.Object.hasOwn({},'key');
${since('es2023')}
globals.Array.from([1]).toSorted();
${since('es2024')}
globals.Promise.withResolvers();
${since('es2025')}
globals.Iterator.from([]);
${since('esnext')}
globals.Temporal.Now.instant();
`,
    );
    using program = api.createProgram([root], { ...options, lib: [lib] });
    validate(program);
  }
  const root = join(dir.path, 'mixed.mts');
  writeFileSync(
    root,
    `
import {globals as worker, type Globals} from '@hostlib/web/globals/worker';
import {globals as edge} from '@hostlib/workerd/globals';
import {globals as server} from '@hostlib/node/globals';
import {globals as page} from '@hostlib/web/globals/window';
declare global { var projectOnly: number; }
declare const globalThis: Globals;
const local:typeof worker=globalThis;
local.Promise.resolve();
page.document.title;
server.process.version;
// @ts-expect-error DOM must not leak into the Worker.
worker.document;
// @ts-expect-error Local declarations have the same boundary.
local.document;
// @ts-expect-error Recursive access must remain isolated.
edge.globalThis.document;
// @ts-expect-error Installed Node types do not extend Window.
page.process;
// @ts-expect-error Custom globals do not enter Node.
server.global.projectOnly;
// @ts-expect-error No custom host properties through the ES projection.
worker.globalThis.projectOnly;
`,
  );
  using program = api.createProgram([root], {
    ...options,
    lib: [...options.lib, 'dom'],
    types: ['node'],
  });
  validate(program);
});

it('projects the entire standard value surface for each ES edition', {
  timeout: 60000,
}, () => {
  using api = new API();
  using dir = mkdtempDisposableSync(join(process.cwd(), '.globals-'));
  const root = join(dir.path, 'surface.mts');
  writeFileSync(
    root,
    `
import type { ECMAScriptGlobals as ES } from '../packages/web/dist/environment.js';
type Expected = Omit<typeof globalThis, 'globalThis'>;
type Assert<T extends true> = T;
type NoMissing = Assert<Exclude<keyof Expected, keyof ES> extends never ? true : false>;
type NoExtra = Assert<Exclude<keyof ES, keyof Expected> extends never ? true : false>;
type Forward = Assert<ES extends Expected ? true : false>;
type Reverse = Assert<Expected extends ES ? true : false>;
`,
  );
  for (const lib of [
    'es5',
    ...Array.from({ length: 11 }, (_, i) => `es${2015 + i}`),
    'esnext',
  ]) {
    using program = api.createProgram([root], { ...options, lib: [lib] });
    validate(program);
  }
});
