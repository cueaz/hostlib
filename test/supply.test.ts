/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import assert from 'node:assert/strict';
import {
  mkdirSync,
  mkdtempDisposableSync,
  readFileSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { networkInterfaces, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { it } from 'node:test';
import { pins, verifyTags } from '../tools/actions.ts';
import { copyTree, runDom } from '../tools/dom/sandbox.ts';
import { changes, inspect, inventory } from '../tools/supply.ts';

it('reports the exact dependency delta and rejects replaced or unhashed lock entries', () => {
  const current = inventory(readFileSync('pnpm-lock.yaml', 'utf8'));
  const before = new Map(current);

  const [name, digest] = current.entries().next().value!;
  before.delete(name);
  before.set('old@1', 'old');
  const expected = [`+ ${name}`, '- old@1'];

  assert.deepStrictEqual(changes(before, current), expected.sort());
  before.set(name, `${digest}bad`);
  assert.throws(() => changes(before, current), /Integrity changed/);
  const lock = readFileSync('pnpm-lock.yaml', 'utf8');
  assert.throws(() => inventory(lock.replace(digest, 'missing')), /integrity/);
  const legacy = current.get('undici-types@6.21.0');
  if (legacy)
    assert.throws(
      () => inventory(lock.replace(legacy, `sha512-${'a'.repeat(86)}==`)),
      /Untrusted/,
    );
});

it('blocks unexpected native binaries and install hooks even when scripts cannot run', () => {
  using tmp = mkdtempDisposableSync(join(tmpdir(), 'hostlib-inspect-'));
  const pkg = { name: 'fixture', version: '1.0.0' };
  for (const stage of ['preinstall', 'install', 'postinstall', 'prepare'])
    assert.throws(
      () => inspect(tmp.path, { ...pkg, scripts: { [stage]: 'echo changed' } }),
      /lifecycle/,
    );
  for (const header of ['7f454c46', 'cffaedfe', '4d5a0000', '0061736d']) {
    writeFileSync(join(tmp.path, 'innocent.txt'), Buffer.from(header, 'hex'));
    assert.throws(() => inspect(tmp.path, pkg), /native dependency/);
  }
});

it('checks immutable action pins and dereferences annotated release tags', () => {
  const sha = 'a'.repeat(40);
  const step = `      - uses: actions/checkout@${sha} # v1.2.3`;
  const actions = pins(step);
  for (const invalid of [
    step.replace(sha, 'main'),
    step.replace('actions/checkout', 'other/checkout'),
    step.replace(sha, 'invalid-ref'),
  ])
    assert.throws(() => pins(invalid), /Unapproved/);
  verifyTags(actions, (_, ref) => `tag\t${ref}\n${sha}\t${ref}^{}`);
  assert.throws(
    () => verifyTags(actions, (_, ref) => `other\t${ref}`),
    /mismatch/,
  );
});

it('isolates DOM inputs, scopes writes and strips inherited credentials', () => {
  using tmp = mkdtempDisposableSync(join(tmpdir(), 'hostlib-restricted-'));
  const root = tmp.path;
  mkdirSync(join(root, 'src'));
  writeFileSync(join(root, 'package.json'), '{"type":"module"}');
  writeFileSync(
    join(root, 'src/build.ts'),
    `
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
assert.equal(process.env.PATH,undefined);
assert.equal(process.env.GITHUB_TOKEN,undefined);
assert.equal(process.permission.has('child'),false);
assert.equal(process.permission.has('worker'),false);
assert.throws(()=>readFileSync(${JSON.stringify(resolve('package.json'))}),{code:'ERR_ACCESS_DENIED'});
assert.throws(()=>writeFileSync('src/escaped',''),{code:'ERR_ACCESS_DENIED'});
writeFileSync('generated/allowed','ok');
`,
  );
  runDom(root);
  assert.equal(readFileSync(join(root, 'generated/allowed'), 'utf8'), 'ok');
  symlinkSync(join(root, 'src'), join(root, 'link'), 'junction');
  assert.throws(
    () => copyTree(join(root, 'link'), join(root, 'copied')),
    /Symlink/,
  );
});

it('keeps hosted generation offline and unprivileged', () => {
  if (process.env.HOSTLIB_OFFLINE === '1') {
    assert.notStrictEqual(process.getuid?.(), 0);
    assert.deepStrictEqual(
      Object.values(networkInterfaces())
        .flat()
        .filter((item) => item && !item.internal),
      [],
    );
    assert.equal(process.env.GITHUB_TOKEN, undefined);
  }
});
