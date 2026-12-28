/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempDisposableSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { it } from 'node:test';
import { isDeepStrictEqual } from 'node:util';
import { isModuleDeclaration, isStringLiteral } from 'typescript/ast/is';
import { API } from 'typescript/sync';
import type { Inventory } from '../tools/generator/inventory.ts';
import {
  auditWorker,
  globalDeclarations,
} from '../tools/generator/inventory.ts';
import { options } from '../tools/generator/program.ts';
import { discoverProfiles } from '../tools/generator/web.ts';
import {
  projectWorkerd,
  runWorker,
  standard,
  standardTypes,
  validateProfile,
} from '../tools/generator/workerd.ts';

import { typeOnlyWorker } from '../tools/release/compatibility.ts';

const read = (path: string) => JSON.parse(readFileSync(path, 'utf8'));

const snapshot = 'apps/cli/dist/coverage.json';

it('verifies every declared worker global independently against the running VM', () => {
  const records: Inventory = read(snapshot).profiles['workerd/globals'];
  const names = Object.keys(records)
    .filter((k) => k.startsWith('global:'))
    .map((k) => k.slice(7));
  assert.ok(names.length);
  const bindings = JSON.parse(
    runWorker(
      `export default {test(){console.log(JSON.stringify(${JSON.stringify(names)}.filter(name=>name in globalThis)))}}`,
    ),
  );
  assert.deepStrictEqual(
    bindings,
    names.filter((name) => records[`global:${name}`]!.status !== 'excluded'),
  );
});

it('requires explicit review of exclusions without native type-only evidence', () => {
  const profiles: Record<string, Inventory> = read(snapshot).profiles;
  assert.deepStrictEqual(
    Object.keys(profiles).sort(),
    Object.keys(read('apps/cli/dist/manifest.json')).sort(),
  );
  const exclusions: Record<string, string[]> = {};
  for (const [path, items] of Object.entries(profiles)) {
    const missing = Object.keys(items)
      .filter(
        (k) =>
          items[k]!.status === 'excluded' && !typeOnlyWorker(path, k, items),
      )
      .sort();
    for (const key of missing) assert.ok(items[key]!.reason);
    if (missing.length) exclusions[path] = missing;
  }
  const reviewed: Record<string, string[]> = read(
    'tools/contracts/exclusions.json',
  );
  // Retired lines remain historical review records. A primary line may move
  // into a versioned profile without changing its source declarations.
  const primary = read('packages/node/package.json').version.split('.')[0];
  const expected = Object.fromEntries(
    Object.entries(reviewed).flatMap(([path, ids]) => {
      const current = path.replace(`node/v${primary}/`, 'node/');
      if (/^node\/v\d+\//.test(current) && !profiles[current]) return [];
      return [[current, ids]];
    }),
  );
  assert.deepStrictEqual(exclusions, expected);
});

it('detects omitted worker bindings even when the transformed module is internally consistent', {
  timeout: 30000,
}, () => {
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
  assert.throws(() => auditWorker(program, entries, workers), /sockets values/);
  assert.throws(
    () =>
      auditWorker(
        program,
        entries.filter((e) => e !== socket),
        workers,
      ),
    /Missing worker module/,
  );
});

it('rejects invalid dates, flag injection, and mixed experimental profiles', () => {
  for (const config of [
    { ...standard, compatibilityDate: '2025-02-30' },
    { ...standard, compatibilityFlags: ['bad"flag'] },
    { ...standard, compatibilityFlags: ['flag', 'flag'] },
    { ...standard, experimental: true, compatibilityFlags: ['nodejs_compat'] },
  ]) {
    assert.throws(() => validateProfile(config));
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
  assert.ok(
    discoverProfiles(api, dir.path).some((item) =>
      isDeepStrictEqual(item, {
        file: 'futureworker.generated.d.ts',
        name: 'future-worker',
        scope: 'FutureWorkerGlobalScope',
      }),
    ),
  );
  writeFileSync(path, 'interface Unrelated {}');
  assert.throws(() => discoverProfiles(api, dir.path), /Review global scope/);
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
    execFileSync(process.execPath, ['tools/release/compare.ts', file], {
      encoding: 'utf8',
    }),
  );
  assert.deepStrictEqual(result.added, ['node/fs/promises#value:writeFile']);
  assert.deepStrictEqual(result.removed, [
    'node/fs/promises#value:removed',
    'workerd/globals#global:onmessage',
  ]);
  assert.deepStrictEqual(result.changed, ['node/fs/promises#value:readFile']);
  assert.strictEqual(result.exclusions?.length, 1);
});

it('matches the paired Workers Types global names, merged declarations and module exports', {
  timeout: 30000,
}, () => {
  using api = new API();
  using tmp = mkdtempDisposableSync(
    join(tmpdir(), 'hostlib-workers-reference-'),
  );
  const inventory = (text: string, name: string) => {
    const file = join(tmp.path, name);
    writeFileSync(file, text);
    using program = api.createProgram([file], options);
    const checker = program.getProject().checker;
    const source = program.getSourceFile(file)!;
    const globals = globalDeclarations(
      source.statements.filter(
        (s) => !isModuleDeclaration(s) || !isStringLiteral(s.name),
      ),
      file,
    );
    const modules = checker
      .getAmbientModules()
      .map((mod) => [
        mod.name,
        checker
          .getExportsOfModule(mod)
          .map((s) => [s.name, s.flags, s.declarations.length])
          .sort(),
      ])
      .sort();
    return {
      globals: [...globals]
        .map(([id, nodes]) => [id, nodes.map((n) => n.kind)])
        .sort(),
      modules,
    };
  };
  const reference = readFileSync(
    new URL(
      './index.d.ts',
      import.meta.resolve('@cloudflare/workers-types/package.json'),
    ),
    'utf8',
  );
  assert.deepStrictEqual(
    inventory(standardTypes().raw, 'runtime.d.ts'),
    inventory(reference, 'reference.d.ts'),
  );
});
