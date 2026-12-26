/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import assert from 'node:assert/strict';
import { Buffer as NativeBuffer } from 'node:buffer';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { readFile as nativeReadFile } from 'node:fs/promises';
import { describe, it } from 'node:test';
import { Buffer } from '@hostlib/node/buffer';
import { readFile } from '@hostlib/node/fs/promises';
import { globals as node } from '@hostlib/node/globals';
import * as windowProfile from '@hostlib/web/globals/window';
import * as workerProfile from '@hostlib/web/globals/worker';

describe('runtime contracts', () => {
  it('preserves native aliases, results and errors', async () => {
    assert.strictEqual(node.Buffer, Buffer);
    assert.strictEqual(Buffer, NativeBuffer);
    assert.strictEqual(readFile, nativeReadFile);
    assert.strictEqual(
      (await readFile('package.json')).toString(),
      await readFile('package.json', 'utf8'),
    );
    await assert.rejects(readFile('package.json/nonexistent'), {
      code: 'ENOTDIR',
    });
  });
  it('recognizes buffers backed by shared memory', () => {
    const backing = new SharedArrayBuffer(16);
    const value: unknown = NativeBuffer.from(backing);
    assert.strictEqual(Buffer.isBuffer(value), true);
    if (Buffer.isBuffer(value)) assert.strictEqual(value.buffer, backing);
  });
  it('exposes only the current realm through each web entry', () => {
    for (const profile of [windowProfile, workerProfile]) {
      assert.deepStrictEqual(Object.keys(profile), ['globals']);
      assert.strictEqual(profile.globals, globalThis);
    }
  });
});

const cli = (...args: string[]) =>
  execFileSync(process.execPath, ['apps/cli/dist/bin.js', ...args], {
    encoding: 'utf8',
  });

describe('hostlib', () => {
  it('distinguishes the CLI release from its indexed host releases', () => {
    const read = (path: string) => JSON.parse(readFileSync(path, 'utf8'));
    assert.strictEqual(
      cli('--version').trim(),
      read('apps/cli/package.json').version,
    );
    const hosts = JSON.parse(cli('versions'));
    for (const name of ['node', 'web', 'workerd']) {
      assert.deepStrictEqual(
        hosts[`@hostlib/${name}`],
        read(`packages/${name}/dist/versions.json`),
      );
    }
  });
  it('finds both access paths', () => {
    const result = cli('find', 'Buffer');
    assert.ok(result.includes('@hostlib/node/globals  globals.Buffer'));
    assert.ok(result.includes('@hostlib/node/buffer  export Buffer'));
  });
  it('compares names without claiming compatibility', () => {
    const diff = cli('diff', 'web/globals/window', 'web/globals/worker');
    assert.match(diff, /^- document$/m);
    assert.doesNotMatch(diff, /^[+-] fetch$/m);
    assert.throws(() => cli('diff', 'web/globals/window', 'unknown'));
  });
});

describe('hostlib explain', () => {
  it('resolves the same declaration through the global and native module', () => {
    assert.strictEqual(
      cli('explain', 'node/globals', 'Buffer'),
      cli('explain', 'node/buffer', 'Buffer'),
    );
    const readFile = cli('explain', 'node/fs/promises', 'readFile');
    assert.ok(readFile.includes('node/buffer#NonSharedBuffer'));
    assert.ok(readFile.includes('fs/promises.d.ts:'));
    assert.ok(readFile.includes('node/fs/promises#FileHandle'));
    assert.ok(
      cli('explain', 'node/events', 'Abortable').includes(
        'node/globals#AbortSignal',
      ),
    );
  });
  it('keeps dependencies in the selected web profile', () => {
    for (const path of ['web/globals/window', 'web/globals/worker']) {
      const text = cli('explain', path, 'fetch');
      assert.ok(text.includes('TypeScript-DOM-lib-generator@'));
      assert.deepStrictEqual(
        text.match(/^ {2}.+$/gm),
        ['RequestInfo', 'RequestInit', 'Response', 'URL'].map(
          (name) => `  ${path}#${name}`,
        ),
      );
    }
    assert.throws(() => cli('explain', 'web/globals/worker', 'document'));
    assert.throws(() => cli('explain', 'web/globals/window', '__proto__'));
  });
});

it('retains Node buffer overloads and native encoded reads', async () => {
  const bytes = Buffer.alloc(4);
  bytes.writeUInt32BE(42);
  assert.strictEqual(bytes.readUInt32BE(), 42);
  assert.strictEqual(
    await readFile(Buffer.from('package.json'), { encoding: 'latin1' }),
    await nativeReadFile('package.json', 'latin1'),
  );
});

it('distinguishes Worker scopes in the generated index', () => {
  const result = cli('find', 'clients');
  assert.ok(
    result.includes('@hostlib/web/globals/service-worker  globals.clients'),
  );
  assert.ok(!result.includes('@hostlib/web/globals/dedicated-worker'));
  assert.ok(
    cli('find', 'WorkerEntrypoint').includes(
      '@hostlib/workerd/cloudflare/workers  export WorkerEntrypoint',
    ),
  );
});

it('reads real handles and preserves abort errors through the package', async () => {
  const { open } = await import('@hostlib/node/fs/promises');
  const handle = await open('package.json');
  try {
    const signal = new node.AbortController().signal;
    assert.strictEqual(
      await readFile(handle, { encoding: 'utf8', signal }),
      await nativeReadFile('package.json', 'utf8'),
    );
    const controller = new node.AbortController();
    controller.abort();
    await assert.rejects(readFile(handle, { signal: controller.signal }), {
      name: 'AbortError',
      code: 'ABORT_ERR',
    });
  } finally {
    await handle.close();
  }
});
