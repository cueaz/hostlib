/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { Buffer as NativeBuffer } from 'node:buffer';
import { execFileSync } from 'node:child_process';
import { readFile as nativeReadFile } from 'node:fs/promises';
import { Buffer } from '@hostlib/node/buffer';
import { readFile } from '@hostlib/node/fs/promises';
import { globals as node } from '@hostlib/node/globals';
import * as windowProfile from '@hostlib/web/window';
import * as workerProfile from '@hostlib/web/worker';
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
  it('exposes only the current realm through each web entry', () => {
    for (const profile of [windowProfile, workerProfile]) {
      expect(Object.keys(profile)).toEqual(['globals']);
      expect(profile.globals).toBe(globalThis);
    }
  });
});

const cli = (...args: string[]) =>
  execFileSync(process.execPath, ['packages/cli/bin.js', ...args], {
    encoding: 'utf8',
  });

describe('hostlib', () => {
  it('finds both access paths', () => {
    const result = cli('find', 'Buffer');
    expect(result).toContain('@hostlib/node/globals  globals.Buffer');
    expect(result).toContain('@hostlib/node/buffer  export Buffer');
  });
  it('compares names without claiming compatibility', () => {
    const diff = cli('diff', 'web/window', 'web/worker');
    expect(diff).toMatch(/^- document$/m);
    expect(diff).not.toMatch(/^[+-] fetch$/m);
    expect(() => cli('diff', 'web/window', 'unknown')).toThrow();
  });
});
