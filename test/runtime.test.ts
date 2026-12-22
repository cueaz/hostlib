/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { Buffer as NativeBuffer } from 'node:buffer';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { readFile as nativeReadFile } from 'node:fs/promises';
import { Buffer } from '@hostlib/node/buffer';
import { readFile } from '@hostlib/node/fs/promises';
import { globals as node } from '@hostlib/node/globals';
import * as windowProfile from '@hostlib/web/globals/window';
import * as workerProfile from '@hostlib/web/globals/worker';
import { describe, expect, it } from 'vitest';

describe('runtime contracts', () => {
  it('preserves native aliases, results and errors', async () => {
    expect(node.Buffer).toBe(Buffer);
    expect(Buffer).toBe(NativeBuffer);
    expect(readFile).toBe(nativeReadFile);
    expect((await readFile('package.json')).toString()).toBe(
      await readFile('package.json', 'utf8'),
    );
    await expect(readFile('package.json/nonexistent')).rejects.toMatchObject({
      code: 'ENOTDIR',
    });
  });
  it('recognizes buffers backed by shared memory', () => {
    const backing = new SharedArrayBuffer(16);
    const value: unknown = NativeBuffer.from(backing);
    expect(Buffer.isBuffer(value)).toBe(true);
    if (Buffer.isBuffer(value)) expect(value.buffer).toBe(backing);
  });
  it('exposes only the current realm through each web entry', () => {
    for (const profile of [windowProfile, workerProfile]) {
      expect(Object.keys(profile)).toEqual(['globals']);
      expect(profile.globals).toBe(globalThis);
    }
  });
});

const cli = (...args: string[]) =>
  execFileSync(process.execPath, ['packages/cli/dist/bin.js', ...args], {
    encoding: 'utf8',
  });

describe('hostlib', () => {
  it('distinguishes the CLI release from its indexed host releases', () => {
    const read = (path: string) => JSON.parse(readFileSync(path, 'utf8'));
    expect(cli('--version').trim()).toBe(
      read('packages/cli/package.json').version,
    );
    const hosts = JSON.parse(cli('versions'));
    for (const name of ['node', 'web', 'workerd']) {
      expect(hosts[`@hostlib/${name}`]).toEqual(
        read(`packages/${name}/dist/versions.json`),
      );
    }
  });
  it('finds both access paths', () => {
    const result = cli('find', 'Buffer');
    expect(result).toContain('@hostlib/node/globals  globals.Buffer');
    expect(result).toContain('@hostlib/node/buffer  export Buffer');
  });
  it('compares names without claiming compatibility', () => {
    const diff = cli('diff', 'web/globals/window', 'web/globals/worker');
    expect(diff).toMatch(/^- document$/m);
    expect(diff).not.toMatch(/^[+-] fetch$/m);
    expect(() => cli('diff', 'web/globals/window', 'unknown')).toThrow();
  });
});

describe('hostlib explain', () => {
  it('resolves the same declaration through the global and native module', () => {
    expect(cli('explain', 'node/globals', 'Buffer')).toBe(
      cli('explain', 'node/buffer', 'Buffer'),
    );
    const readFile = cli('explain', 'node/fs/promises', 'readFile');
    expect(readFile).toContain('node/buffer#NonSharedBuffer');
    expect(readFile).toContain('fs/promises.d.ts:');
    expect(readFile).toContain('node/fs/promises#FileHandle');
    expect(cli('explain', 'node/events', 'Abortable')).toContain(
      'node/globals#AbortSignal',
    );
  });
  it('keeps dependencies in the selected web profile', () => {
    for (const path of ['web/globals/window', 'web/globals/worker']) {
      const text = cli('explain', path, 'fetch');
      expect(text).toContain('TypeScript-DOM-lib-generator@');
      expect(text.match(/^ {2}.+$/gm)).toEqual(
        ['RequestInfo', 'RequestInit', 'Response', 'URL'].map(
          (name) => `  ${path}#${name}`,
        ),
      );
    }
    expect(() => cli('explain', 'web/globals/worker', 'document')).toThrow();
    expect(() => cli('explain', 'web/globals/window', '__proto__')).toThrow();
  });
});

it('retains Node buffer overloads and native encoded reads', async () => {
  const bytes = Buffer.alloc(4);
  bytes.writeUInt32BE(42);
  expect(bytes.readUInt32BE()).toBe(42);
  expect(
    await readFile(Buffer.from('package.json'), { encoding: 'latin1' }),
  ).toBe(await nativeReadFile('package.json', 'latin1'));
});

it('distinguishes Worker scopes in the generated index', () => {
  const result = cli('find', 'clients');
  expect(result).toContain(
    '@hostlib/web/globals/service-worker  globals.clients',
  );
  expect(result).not.toContain('@hostlib/web/globals/dedicated-worker');
  expect(cli('find', 'WorkerEntrypoint')).toContain(
    '@hostlib/workerd/cloudflare/workers  export WorkerEntrypoint',
  );
});

it('reads real handles and preserves abort errors through the package', async () => {
  const { open } = await import('@hostlib/node/fs/promises');
  const handle = await open('package.json');
  try {
    const signal = new node.AbortController().signal;
    expect(await readFile(handle, { encoding: 'utf8', signal })).toBe(
      await nativeReadFile('package.json', 'utf8'),
    );
    const controller = new node.AbortController();
    controller.abort();
    await expect(
      readFile(handle, { signal: controller.signal }),
    ).rejects.toMatchObject({ name: 'AbortError', code: 'ABORT_ERR' });
  } finally {
    await handle.close();
  }
});
