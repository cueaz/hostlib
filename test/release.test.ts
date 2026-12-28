/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  mkdirSync,
  mkdtempDisposableSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { it } from 'node:test';
import {
  compareCoverage,
  compareDeclarations,
} from '../tools/release/compatibility.ts';
import { phase, selectLines, supported } from '../tools/release/lifecycle.ts';
import { aligned, bump, pending, releaseBatch } from '../tools/release/plan.ts';
import {
  candidates,
  catalogRow,
  metadata,
  paired,
  webVersion,
} from '../tools/release/upstream.ts';

it('selects only mature stable versions and intersects runtime and type releases', () => {
  const versions = {
    '24.9.0': {},
    '24.10.0': {},
    '24.11.0': { deprecated: 'withdrawn' },
    '25.0.0-rc.1': {},
    '25.0.0': {},
  };
  const time = Object.fromEntries(
    Object.keys(versions).map((v) => [
      v,
      v === '25.0.0' ? '2026-01-09' : '2026-01-01',
    ]),
  );
  assert.deepStrictEqual(
    candidates(
      { 'dist-tags': { latest: '25.0.0' }, versions, time },
      Date.parse('2026-01-10'),
    ),
    ['24.10.0', '24.9.0'],
  );
  assert.deepStrictEqual(
    paired(['1.20261219.1', '1.20261218.1'], ['5.20261218.1']),
    {
      workerd: '1.20261218.1',
      '@cloudflare/workers-types': '5.20261218.1',
    },
  );
  assert.throws(() => paired(['1.20261219.1'], ['5.20261219.2']));
});

it('preserves the existing major and updates maintained majors independently', () => {
  using tmp = mkdtempDisposableSync(join(tmpdir(), 'hostlib-major-'));
  const cwd = tmp.path;
  mkdirSync(join(cwd, 'packages/node'), { recursive: true });
  writeFileSync(join(cwd, 'package.json'), '{"devDependencies":{}}');
  writeFileSync(
    join(cwd, 'packages/node/package.json'),
    '{"version":"26.3.1"}',
  );
  writeFileSync(join(cwd, 'packages/node/versions.json'), '{"24":"24.2.3"}');
  writeFileSync(
    join(cwd, 'pnpm-workspace.yaml'),
    "catalog:\n  node24: npm:@types/node@24.1.0\n  '@types/node': 26.5.1\n",
  );
  execFileSync(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      `import {update} from ${JSON.stringify(resolve('tools/release/upstream.ts'))};await update('node',async()=>['28.0.1','26.5.1','24.2.0'],async()=>({v26:{start:'2000-01-01',end:'2099-12-31'},v28:{start:'2000-01-01',end:'2099-12-31'},v24:{start:'2000-01-01',end:'2099-12-31'}}));`,
    ],
    { cwd },
  );
  const text = readFileSync(join(cwd, 'pnpm-workspace.yaml'), 'utf8');
  assert.ok(text.includes('node26: npm:@types/node@26.5.1'));
  assert.ok(text.includes('node24: npm:@types/node@24.2.0'));
  assert.ok(text.includes("'@types/node': 28.0.1"));
  assert.deepStrictEqual(
    JSON.parse(readFileSync(join(cwd, 'packages/node/versions.json'), 'utf8')),
    { '24': '24.2.3', '26': '26.3.1' },
  );
});

it('resumes incomplete batches without retagging maintenance releases as latest', () => {
  const first = pending(new Set());
  assert.strictEqual(first.filter((p) => p.bootstrap)?.length, 5);
  for (const item of first.filter((p) => /^node\d+$/.test(p.key)))
    assert.strictEqual(item.distTag, `node-${item.version.split('.')[0]}`);
  const tags = new Set(first.map((p) => p.tag));
  assert.deepStrictEqual(pending(tags), []);
  const main = first.find((p) => p.key === 'node')!;
  tags.delete(main.tag);
  assert.deepStrictEqual(pending(tags), [{ ...main, bootstrap: false }]);
  assert.strictEqual(bump('24.1.9', false), '24.1.10');
  assert.strictEqual(bump('24.1.9', true), '24.2.0');
});

it('detects lost exports and unreviewed exclusions', () => {
  const item = { status: 'emitted', signature: 'x', lines: [1] } as const;
  const entry = { ...item, lines: [1] };
  assert.ok(
    compareCoverage({ a: { f: entry } }, { a: {} }).issues.includes('a#f'),
  );
  assert.ok(
    compareCoverage(
      { a: {} },
      { a: { g: { ...entry, status: 'excluded' } } },
    ).issues.includes('a#g'),
  );
});

it('checks changed declaration trees including overload order and optionality', {
  timeout: 30000,
}, () => {
  using tmp = mkdtempDisposableSync(join(tmpdir(), 'hostlib-types-'));
  const [a, b] = ['old', 'next'].map((name) => join(tmp.path, name)) as [
    string,
    string,
  ];
  mkdirSync(a);
  mkdirSync(b);
  const base =
    'export interface Config { token: string; }\nexport function f(a:string):1;\nexport function f(a:number):2;';
  writeFileSync(join(a, 'index.d.ts'), base);
  const compare = (text: string) => {
    writeFileSync(join(b, 'index.d.ts'), text);
    return compareDeclarations(a, b);
  };
  assert.deepStrictEqual(compare(`/** new docs */${base}`), {
    issues: [],
    added: false,
  });
  assert.deepStrictEqual(
    compare(base.replace('string; }', 'string; flag?: boolean; }')),
    { issues: [], added: true },
  );
  for (const text of [
    base.replace('string; }', 'string; flag: boolean; }'),
    base.replace('token:', 'readonly token:'),
    base.replace('a:string', 'a:boolean'),
    base.replace('a:string', 'a:string | number'),
    base.split('\n').reverse().join('\n'),
  ])
    assert.ok(compare(text).issues.length > 0);
  const nested = 'export namespace N { function f(x:string): void; }';
  writeFileSync(join(a, 'index.d.ts'), nested);
  assert.deepStrictEqual(
    compare(nested.replace('x:string', 'x:string | number')),
    {
      issues: [],
      added: true,
    },
  );
  assert.ok(
    compare(nested.replace('x:string', 'x:string | any')).issues.length > 0,
  );
});

it('scopes dependency changes to exactly one catalog entry', () => {
  const input = [
    'allowBuilds:',
    '  workerd: false',
    'catalog:',
    '  workerd: 1.20261217.1',
    'other:',
    '  workerd: false',
  ];
  assert.strictEqual(catalogRow(input, 'workerd'), 3);
  assert.throws(() =>
    catalogRow(
      ['catalog:', "  'workerd': 1.0.0", '  workerd: 1.0.1'],
      'workerd',
    ),
  );
  assert.throws(() => catalogRow(input.slice(0, 2), 'workerd'));
  assert.throws(() => catalogRow([...input, ...input], 'workerd'));
});

it('resolves every pinned DOM input in the actual workspace catalog', () => {
  const catalog = readFileSync('pnpm-workspace.yaml', 'utf8').split('\n');
  const { devDependencies } = JSON.parse(
    readFileSync('tools/dom/package.json', 'utf8'),
  );
  for (const name of Object.keys(devDependencies))
    assert.ok(catalogRow(catalog, name) > 0, name);
});

it('aligns release lines and freezes retired inputs', () => {
  assert.strictEqual(aligned('24.19.0', '24.19.6'), '24.19.1');
  assert.strictEqual(aligned('24.19.1', '24.20.5'), '24.20.0');
  assert.strictEqual(aligned('5.20261217.1', '5.20261218.2'), '5.20261218.0');
  assert.throws(() => aligned('24.19.1', '24.18.5'));
  const calendar = { v22: { start: '2024-04-24', end: '2027-04-30' } };
  assert.strictEqual(supported(calendar, '22', '2027-04-30'), true);
  assert.strictEqual(supported(calendar, '22', '2027-05-01'), false);
  assert.throws(() => supported(calendar, '28', '2027-05-01'));
});

it('binds IDL and browser data to the same mature generator revision', () => {
  for (const name of ['@webref/idl', '@mdn/browser-compat-data']) {
    const lock = {
      packages: { [`node_modules/${name}`]: { version: '1.0.0' } },
    };
    assert.strictEqual(webVersion(name, ['1.1.0', '1.0.0'], lock), '1.0.0');
    assert.throws(() => webVersion(name, ['1.1.0'], lock));
    assert.throws(() => webVersion(name, ['1.0.0'], { packages: {} }));
  }
  assert.strictEqual(
    webVersion('@webref/css', ['1.1.0', '1.0.0'], { packages: {} }),
    '1.1.0',
  );
});

it('requires independent source fingerprints on both sides of a breaking change', () => {
  using tmp = mkdtempDisposableSync(join(tmpdir(), 'hostlib-payload-'));
  const before = join(tmp.path, 'before'),
    after = join(tmp.path, 'after');
  mkdirSync(before);
  mkdirSync(after);
  const source = 'namespace Payload { interface Data { names: string[] } }';
  const next = source.replace('string[]', 'Array<string | null>');
  const file = 'example.d.cts';
  const project = (text: string) => `declare ${text}\nexport = Payload;`;
  const profiles = (text: string) => ({
    'node/v30/example': {
      'source:example#Payload': {
        status: 'transformed' as const,
        lines: [1],
        signature: createHash('sha256').update(text).update('\0').digest('hex'),
      },
    },
  });
  writeFileSync(join(before, file), project(source));
  writeFileSync(join(after, file), project(next));
  const evidence = {
    prefix: 'node/v30/',
    before: profiles(source),
    after: profiles(next),
    changes: new Set<string>(),
  };
  assert.ok(compareDeclarations(before, after).issues.length);
  assert.ok(
    compareDeclarations(before, after, {
      ...evidence,
      before: profiles('mismatch'),
    }).issues.length,
  );
  assert.deepStrictEqual(
    compareDeclarations(before, after, evidence).issues,
    [],
  );
  assert.deepStrictEqual([...evidence.changes], ['node/v30/example#Payload']);
  writeFileSync(
    join(after, file),
    project(next.replace('names:', 'extra: number; names:')),
  );
  assert.ok(compareDeclarations(before, after, evidence).issues.length);
});

it('checks ambient inputs, overload order and the generated facade independently', () => {
  using tmp = mkdtempDisposableSync(join(tmpdir(), 'hostlib-ambient-'));
  const a = join(tmp.path, 'old'),
    b = join(tmp.path, 'next');
  mkdirSync(a);
  mkdirSync(b);
  const overloads = [
    'declare function read(x: string): 1;',
    'declare function read(x: number): 2;',
  ];
  const type = 'interface State { ready: boolean }';
  const facade = `interface HostBindings {
  readonly globalThis: Globals;
  readonly read: typeof read;
}
type Globals = HostBindings;
export type { Globals, State };`;
  const source = (nodes: string[]) => `${nodes.join('\n')}\n${facade}`;
  const item = (nodes: string[]) => ({
    status: 'emitted' as const,
    lines: [1],
    signature: createHash('sha256')
      .update(`${nodes.join('\0')}\0`)
      .digest('hex'),
  });
  for (const [prefix, file, path] of [
    ['web/', 'window.d.ts', 'web/globals/window'],
    ['workerd/', 'globals.d.ts', 'workerd/globals'],
  ] as const) {
    const profiles = (nodes: string[]) => ({
      [path]: { 'global:read': item(nodes), 'type:State': item([type]) },
    });
    const evidence = {
      prefix,
      before: profiles(overloads),
      after: profiles(overloads),
      changes: new Set<string>(),
    };
    writeFileSync(join(a, file), source([type, ...overloads]));
    const check = (text: string) => {
      writeFileSync(join(b, file), text);
      return compareDeclarations(a, b, evidence);
    };
    assert.deepStrictEqual(check(source([...overloads, type])).issues, []);
    assert.throws(
      () => check(source([type, ...overloads.toReversed()])),
      /Source mismatch/,
    );
    assert.throws(
      () =>
        check(source([type, ...overloads]).replace('typeof read', 'unknown')),
      /readonly read/,
    );
    evidence.after = profiles(overloads.toReversed());
    assert.deepStrictEqual(
      check(source([type, ...overloads.toReversed()])).issues,
      [],
    );
    assert.deepStrictEqual([...evidence.changes], [`${path}#global:read`]);
    writeFileSync(join(b, file), source([type, ...overloads]));
  }
});

it('retries transient metadata failures with bounded backoff and rejects invalid inputs', async () => {
  const delays: number[] = [];
  const wait = async (ms: number) => {
    delays.push(ms);
  };
  const url = 'https://example.invalid/inputs';
  const results = [
    new Response(null, { status: 503 }),
    new Response(null, { status: 429, headers: { 'Retry-After': '4' } }),
    Response.json({ ok: true }),
  ];
  assert.deepStrictEqual(
    await metadata(url, async () => results.shift()!, wait),
    { ok: true },
  );
  assert.deepStrictEqual(delays, [1000, 4000]);
  delays.length = 0;
  await assert.rejects(
    metadata(url, async () => new Response(null, { status: 404 }), wait),
    /HTTP 404/,
  );
  await assert.rejects(
    metadata(url, async () => new Response('invalid'), wait),
    SyntaxError,
  );
  assert.deepStrictEqual(delays, []);
  await assert.rejects(
    metadata(
      url,
      async () => {
        throw new TypeError('offline');
      },
      wait,
    ),
    /offline/,
  );
  assert.deepStrictEqual(delays, [1000, 2000, 4000]);
});

it('accepts type-only additions only when the worker type is emitted from the same source', () => {
  const path = 'workerd/globals';
  const type = { status: 'emitted' as const, lines: [1], signature: 'a' };
  const value = {
    ...type,
    status: 'excluded' as const,
    reason: 'Unavailable in the selected runtime',
  };
  const missing = { 'global:Example': value, 'type:Example': type };
  const empty = { [path]: {} };
  assert.deepStrictEqual(
    compareCoverage(empty, { [path]: missing }).issues,
    [],
  );
  for (const records of [
    { 'global:Example': value },
    { ...missing, 'type:Example': { ...type, signature: 'b' } },
    { ...missing, 'global:Example': { ...value, reason: 'unknown' } },
  ]) {
    assert.ok(compareCoverage(empty, { [path]: records }).issues.length);
  }
  const available = {
    [path]: {
      ...missing,
      'global:Example': { ...type, status: 'transformed' as const },
    },
  };
  assert.deepStrictEqual(compareCoverage({ [path]: missing }, available), {
    added: true,
    issues: [],
  });
  assert.ok(compareCoverage(available, { [path]: missing }).issues.length);
});

it('requires a matching source fingerprint for new native constants', () => {
  using tmp = mkdtempDisposableSync(join(tmpdir(), 'hostlib-const-'));
  const a = join(tmp.path, 'old'),
    b = join(tmp.path, 'new');
  mkdirSync(a);
  mkdirSync(b);
  const base = 'export function read(): void;';
  writeFileSync(join(a, 'api.d.ts'), base);
  const statement = 'added: unique symbol';
  const item = {
    status: 'emitted' as const,
    signature: createHash('sha256')
      .update(statement)
      .update('\0')
      .digest('hex'),
    lines: [1],
  };
  const evidence = {
    prefix: 'workerd/',
    before: {},
    after: { 'workerd/api': { 'value:added': item } },
    changes: new Set<string>(),
  };
  const check = (text: string) => {
    writeFileSync(join(b, 'api.d.ts'), `${base}\nexport const ${text};`);
    return compareDeclarations(a, b, evidence);
  };
  assert.deepStrictEqual(check(statement), { added: true, issues: [] });
  assert.ok(check('added: string').issues.length);
});

it('derives runtime stages from UTC dates, including odd majors and a missing maintenance date', () => {
  const calendar = {
    v31: {
      alpha: '2029-11-01',
      start: '2030-04-01',
      lts: '2030-10-01',
      maintenance: '2031-10-01',
      end: '2033-04-30',
    },
  };
  for (const [day, status] of [
    ['2029-10-31', 'future'],
    ['2029-11-01', 'alpha'],
    ['2030-04-01', 'current'],
    ['2030-10-01', 'lts'],
    ['2031-10-01', 'maintenance'],
    ['2033-04-30', 'maintenance'],
    ['2033-05-01', 'eol'],
  ] as const)
    assert.strictEqual(phase(calendar, '31', day), status);
  assert.throws(() =>
    phase(
      { ...calendar, v31: { ...calendar.v31, lts: '2030-02-30' } },
      '31',
      '2031-01-01',
    ),
  );
  const next = {
    ...calendar,
    v32: { start: '2031-04-01', lts: '2031-10-01', end: '2034-04-30' },
    v33: { start: '2032-04-01', end: '2035-04-30' },
  };
  const versions = ['33.0.0', '32.1.0', '31.4.0'];
  assert.deepStrictEqual(
    [...selectLines(next, '2032-06-01', versions, ['31']).selected.keys()],
    ['33', '32', '31'],
  );
  assert.deepStrictEqual(
    selectLines(next, '2033-05-01', versions, ['31', '32']).retired,
    ['31'],
  );
  assert.deepStrictEqual(
    [
      ...selectLines(next, '2032-06-01', versions.slice(1), [
        '31',
      ]).selected.keys(),
    ],
    ['32', '31'],
  );
  assert.throws(() =>
    selectLines(next, '2032-06-01', versions.slice(0, 1), ['31']),
  );
  assert.throws(() => selectLines(next, '2032-06-01', versions, ['29']));
});

it('keeps plugin bootstrap independent of scheduled host batches', () => {
  const all = pending(new Set());
  const plugin = all.find((item) => item.key === 'unplugin')!;
  const web = { ...all.find((item) => item.key === 'web')!, bootstrap: false };
  assert.equal(plugin.name, '@hostlib/unplugin');
  assert.equal(plugin.distTag, 'latest');
  assert.equal(plugin.tag, `unplugin-v${plugin.version}`);
  for (const mode of ['node', 'web', 'workerd', 'attest'])
    assert.deepEqual(releaseBatch([plugin], mode), []);
  for (const mode of ['authored', 'retry', 'verify']) {
    assert.deepEqual(releaseBatch([plugin], mode), [plugin]);
    assert.deepEqual(releaseBatch([plugin, web], mode), [web]);
  }
  assert.deepEqual(releaseBatch([plugin, web], 'web'), [web]);
  const registered = { ...plugin, bootstrap: false };
  assert.deepEqual(releaseBatch([registered, web], 'authored'), [
    registered,
    web,
  ]);
});
