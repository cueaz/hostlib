/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { execFileSync } from 'node:child_process';
import {
  mkdirSync,
  mkdtempDisposableSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { expect, it } from 'vitest';
import {
  compareCoverage,
  compareDeclarations,
} from '../tools/release/compatibility.ts';
import { aligned, bump, pending } from '../tools/release/plan.ts';
import {
  candidates,
  catalogRow,
  paired,
  supported,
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
  expect(
    candidates(
      { 'dist-tags': { latest: '25.0.0' }, versions, time },
      Date.parse('2026-01-10'),
    ),
  ).toEqual(['24.10.0', '24.9.0']);
  expect(paired(['1.20261219.1', '1.20261218.1'], ['5.20261218.1'])).toEqual({
    workerd: '1.20261218.1',
    '@cloudflare/workers-types': '5.20261218.1',
  });
  expect(() => paired(['1.20261219.1'], ['5.20261219.2'])).toThrow();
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
      `import {update} from ${JSON.stringify(resolve('tools/release/upstream.ts'))};await update('node',async()=>['28.0.1','24.2.0'],async()=>({v28:{start:'2000-01-01',end:'2099-12-31'},v24:{start:'2000-01-01',end:'2099-12-31'}}));`,
    ],
    { cwd },
  );
  const text = readFileSync(join(cwd, 'pnpm-workspace.yaml'), 'utf8');
  expect(text).toContain('node26: npm:@types/node@26.5.1');
  expect(text).toContain('node24: npm:@types/node@24.2.0');
  expect(text).toContain("'@types/node': 28.0.1");
  expect(
    JSON.parse(readFileSync(join(cwd, 'packages/node/versions.json'), 'utf8')),
  ).toEqual({ '24': '24.2.3', '26': '26.3.1' });
});
it('resumes incomplete batches without retagging maintenance releases as latest', () => {
  const first = pending(new Set());
  expect(first.filter((p) => p.bootstrap)).toHaveLength(4);
  expect(first.find((p) => p.key === 'node22')?.distTag).toBe('node-22');
  const tags = new Set(first.map((p) => p.tag));
  expect(pending(tags)).toEqual([]);
  const main = first.find((p) => p.key === 'node')!;
  tags.delete(main.tag);
  expect(pending(tags)).toEqual([{ ...main, bootstrap: false }]);
  expect(bump('24.1.9', false)).toBe('24.1.10');
  expect(bump('24.1.9', true)).toBe('24.2.0');
});
it('detects lost exports and unreviewed exclusions', () => {
  const item = { status: 'emitted', signature: 'x', lines: [1] } as const;
  const entry = { ...item, lines: [1] };
  expect(compareCoverage({ a: { f: entry } }, { a: {} }).issues).toContain(
    'a#f',
  );
  expect(
    compareCoverage({ a: {} }, { a: { g: { ...entry, status: 'excluded' } } })
      .issues,
  ).toContain('a#g');
});
it('checks changed declaration trees including overload order and optionality', () => {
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
  expect(compare(`/** new docs */${base}`)).toEqual({
    issues: [],
    added: false,
  });
  expect(
    compare(base.replace('string; }', 'string; flag?: boolean; }')),
  ).toEqual({ issues: [], added: true });
  for (const text of [
    base.replace('string; }', 'string; flag: boolean; }'),
    base.replace('token:', 'readonly token:'),
    base.replace('a:string', 'a:boolean'),
    base.replace('a:string', 'a:string | number'),
    base.split('\n').reverse().join('\n'),
  ])
    expect(compare(text).issues.length).toBeGreaterThan(0);
  const nested = 'export namespace N { function f(x:string): void; }';
  writeFileSync(join(a, 'index.d.ts'), nested);
  expect(compare(nested.replace('x:string', 'x:string | number'))).toEqual({
    issues: [],
    added: true,
  });
  expect(
    compare(nested.replace('x:string', 'x:string | any')).issues.length,
  ).toBeGreaterThan(0);
}, 30000);

it('scopes dependency changes to exactly one catalog entry', () => {
  const input = [
    'allowBuilds:',
    '  workerd: false',
    'catalog:',
    '  workerd: 1.20261217.1',
    'other:',
    '  workerd: false',
  ];
  expect(catalogRow(input, 'workerd')).toBe(3);
  expect(() => catalogRow(input.slice(0, 2), 'workerd')).toThrow();
  expect(() => catalogRow([...input, ...input], 'workerd')).toThrow();
});

it('aligns release lines and freezes retired inputs', () => {
  expect(aligned('24.19.0', '24.19.6')).toBe('24.19.1');
  expect(aligned('24.19.1', '24.20.5')).toBe('24.20.0');
  expect(aligned('5.20261217.1', '5.20261218.2')).toBe('5.20261218.0');
  expect(() => aligned('24.19.1', '24.18.5')).toThrow();
  const calendar = { v22: { start: '2024-04-24', end: '2027-04-30' } };
  expect(supported(calendar, '22', '2027-04-30')).toBe(true);
  expect(supported(calendar, '22', '2027-05-01')).toBe(false);
  expect(() => supported(calendar, '28', '2027-05-01')).toThrow();
});
