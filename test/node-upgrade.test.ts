/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  appendFileSync,
  copyFileSync,
  cpSync,
  mkdirSync,
  mkdtempDisposableSync,
  readFileSync,
  symlinkSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { it } from 'node:test';
import { node, undici } from '../tools/generator/node-source.ts';

// Exercise the real generator in a separate workspace. Only the disposable
// input package changes. No production registry or export map edits.
it('discovers new nested built-ins and merged declarations after an upstream update', {
  timeout: 30000,
}, () => {
  using tmp = mkdtempDisposableSync(
    join(process.cwd(), 'packages/.stage-upgrade-'),
  );
  const cwd = tmp.path;
  const copy = (name: string) => {
    const target = join(cwd, name);
    mkdirSync(dirname(target), { recursive: true });
    copyFileSync(name, target);
  };
  for (const file of [
    'package.json',
    'pnpm-workspace.yaml',
    'tools/dependencies.ts',
    'packages/node/package.json',
    'packages/node/versions.json',
    'packages/node/README.md',
    'LICENSE',
    'packages/web/package.json',
    'packages/workerd/package.json',
  ])
    copy(file);
  for (const dir of ['tools/generator', 'tools/dom'])
    cpSync(dir, join(cwd, dir), {
      recursive: true,
      filter: (path) => !path.endsWith('node_modules'),
    });
  const modules = join(cwd, 'node_modules');
  const types = join(modules, '@types/node');
  cpSync(node.root, types, { recursive: true });
  symlinkSync(undici.root, join(modules, 'undici-types'), 'dir');
  appendFileSync(
    join(types, 'index.d.ts'),
    `
declare module "node:future/sub" {
  import type { FileHandle } from "node:fs/promises";
  interface Options { handle: FileHandle }
  function inspect(options: Options): Promise<Buffer>;
}
declare module "node:future/sub" {
  interface Options { signal: AbortSignal }
  function inspect(options: Options, encoding: BufferEncoding): Promise<string>;
}
`,
  );
  execFileSync(process.execPath, ['tools/generator/index.ts', 'node'], { cwd });
  const output = join(cwd, 'packages/node/dist/future/sub');
  assert.ok(
    readFileSync(`${output}.js`, 'utf8').includes(
      "export * from 'node:future/sub'",
    ),
  );
  const declarations = readFileSync(`${output}.d.cts`, 'utf8');
  assert.strictEqual(
    declarations.match(/export interface Options/g)?.length,
    2,
  );
  assert.strictEqual(
    declarations.match(/export declare function inspect/g)?.length,
    2,
  );
  assert.ok(declarations.includes('signal: AbortSignal'));
  assert.ok(declarations.includes('handle: FileHandle'));
});
