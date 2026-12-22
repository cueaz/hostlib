/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { execFileSync } from 'node:child_process';
import { mkdtempDisposableSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { API } from 'typescript/sync';
import { expect, it } from 'vitest';
import type { Inventory } from '../tools/generator/inventory.ts';
import { auditWorker } from '../tools/generator/inventory.ts';
import { options } from '../tools/generator/program.ts';
import { discoverProfiles } from '../tools/generator/web.ts';
import {
  projectWorkerd,
  standard,
  standardTypes,
  validateProfile,
} from '../tools/generator/workerd.ts';

const read = (path: string) => JSON.parse(readFileSync(path, 'utf8'));
const snapshot = 'apps/cli/dist/coverage.json';
it('requires explicit review of every change to the standard exclusions', () => {
  const profiles: Record<string, Inventory> = read(snapshot).profiles;
  expect(Object.keys(profiles).sort()).toEqual(
    Object.keys(read('apps/cli/dist/manifest.json')).sort(),
  );
  const exclusions: Record<string, string[]> = {};
  for (const [path, items] of Object.entries(profiles)) {
    const missing = Object.keys(items)
      .filter((k) => items[k]!.status === 'excluded')
      .sort();
    for (const key of missing) expect(items[key]!.reason).toBeTruthy();
    if (missing.length) exclusions[path] = missing;
  }
  expect(exclusions).toEqual(read('tools/contracts/exclusions.json'));
});

it('detects omitted worker bindings even when the transformed module is internally consistent', () => {
  using api = new API();
  const entries = projectWorkerd(api).slice(1);
  using tmp = mkdtempDisposableSync(join(tmpdir(), 'worker-source-'));
  const file = join(tmp.path, 'index.d.ts');
  writeFileSync(file, standardTypes().raw);
  using program = api.createProgram([file], options);
  const workers = entries.find((e) => e.native === 'cloudflare:workers')!
    .surface.exports;
  const socket = entries.find((e) => e.native === 'cloudflare:sockets')!;
  socket.surface.exports = [];
  expect(() => auditWorker(program, entries, workers)).toThrow(
    /sockets values/,
  );
  expect(() =>
    auditWorker(
      program,
      entries.filter((e) => e !== socket),
      workers,
    ),
  ).toThrow(/Missing worker module/);
}, 30000);

it('rejects invalid dates, flag injection, and mixed experimental profiles', () => {
  for (const config of [
    { ...standard, compatibilityDate: '2025-02-30' },
    { ...standard, compatibilityFlags: ['bad"flag'] },
    { ...standard, compatibilityFlags: ['flag', 'flag'] },
    { ...standard, experimental: true, compatibilityFlags: ['nodejs_compat'] },
  ]) {
    expect(() => validateProfile(config)).toThrow();
  }
});

it('discovers a new Web flavor and rejects an ambiguous scope', () => {
  using api = new API();
  using dir = mkdtempDisposableSync(join(tmpdir(), 'hostlib-web-'));
  for (const name of [
    'dom',
    'webworker',
    'sharedworker',
    'dedicatedworker',
    'serviceworker',
    'audioworklet',
  ])
    writeFileSync(join(dir.path, `${name}.generated.d.ts`), '');
  const path = join(dir.path, 'futureworker.generated.d.ts');
  writeFileSync(path, 'interface FutureWorkerGlobalScope {}');
  expect(discoverProfiles(api, dir.path)).toContainEqual({
    file: 'futureworker.generated.d.ts',
    name: 'future-worker',
    scope: 'FutureWorkerGlobalScope',
  });
  writeFileSync(path, 'interface Unrelated {}');
  expect(() => discoverProfiles(api, dir.path)).toThrow(/Review global scope/);
});

it('compares overload signatures, additions, removals and exclusions while ignoring line shifts', () => {
  using tmp = mkdtempDisposableSync(join(tmpdir(), 'hostlib-api-'));
  const before = read(snapshot);
  const profile = before.profiles['node/fs/promises'];
  const file = join(tmp.path, 'before.json');
  profile['value:open'].lines = [42];
  profile['value:readFile'].signature = '0'.repeat(64);
  profile['value:removed'] = profile['value:open'];
  delete profile['value:writeFile'];
  before.profiles['workerd/globals']['global:onmessage'].status = 'emitted';
  writeFileSync(file, JSON.stringify(before));
  const result = JSON.parse(
    execFileSync(process.execPath, ['apps/cli/dist/bin.js', 'compare', file], {
      encoding: 'utf8',
    }),
  );
  expect(result.added).toEqual(['node/fs/promises#value:writeFile']);
  expect(result.removed).toEqual([
    'node/fs/promises#value:removed',
    'workerd/globals#global:onmessage',
  ]);
  expect(result.changed).toEqual(['node/fs/promises#value:readFile']);
  expect(result.exclusions).toHaveLength(1);
});
