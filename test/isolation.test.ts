/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { it } from 'node:test';
import { isExternalModule } from 'typescript/ast/utils';
import { API, SymbolFlags } from 'typescript/sync';
import { banner } from '../tools/generator/notices.ts';
import { options, validate } from '../tools/generator/program.ts';

const files = (dir: string) =>
  readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((file) => file.isFile())
    .map((file) => resolve(file.parentPath, file.name));

const packages = ['web', 'node', 'workerd'];

const outputs = [
  ...packages.flatMap((name) => files(`packages/${name}/dist`)),
  ...files('packages/node/lines'),
];

it('marks maintained sources after any shebang', () => {
  const sources = [
    '.pnpmfile.mjs',
    ...readdirSync('tools')
      .filter((name) => name.endsWith('.ts'))
      .map((name) => `tools/${name}`),
    ...files('tools/release'),
    ...files('apps/cli/src'),
    ...files('test'),
    ...files('tools/generator'),
    'tools/dom/generate.ts',
    'tools/dom/sandbox.ts',
  ];
  for (const file of sources) {
    if (!/\.[cm]?[jt]s$/.test(file)) continue;
    const expected = banner();
    const text = readFileSync(file, 'utf8').replace(/^#!.*\n/, '');
    assert.strictEqual(text.startsWith(expected), true, file);
  }
});

it('keeps upstream notices and marks generated code consistently', () => {
  for (const file of outputs.filter((name) => /\.(?:js|cts|ts)$/.test(name))) {
    const text = readFileSync(file, 'utf8');
    if (file.endsWith('.js') || /environment\.d\.c?ts$/.test(file)) {
      assert.strictEqual(text.startsWith(banner()), true, file);
      continue;
    }
    const header = text.slice(0, text.indexOf('*/'));
    assert.ok(header.includes(' * Adapted by hostlib from '), file);
    assert.ok(!header.includes('cueaz'), file);
    if (file.includes(`${sep}node${sep}`)) {
      const dependency = file.includes(`${sep}undici${sep}`)
        ? 'undici'
        : 'node';
      const line =
        file.replaceAll(sep, '/').match(/node\/(lines\/\d+\/)/)?.[1] ?? '';
      const notice = `${line}dist/LICENSES/${dependency}.txt`;
      const copyright = readFileSync(`packages/node/${notice}`, 'utf8').match(
        /Copyright .+/,
      )![0];
      assert.ok(header.includes(copyright), file);
      assert.ok(header.includes(`dist/LICENSES/${dependency}.txt`), file);
      assert.ok(header.includes('SPDX-License-Identifier: MIT\n'), file);
    } else {
      const worker = file.includes(`${sep}workerd${sep}`);
      const name = worker ? 'workerd' : 'dom';
      assert.ok(
        header.includes(`See dist/LICENSES/${name}.txt in the package.`),
        file,
      );
      if (worker) {
        assert.ok(
          text.includes('Copyright (c) Cloudflare. All rights reserved.'),
          file,
        );
        assert.ok(
          text.includes(
            'Copyright (c) Microsoft Corporation. All rights reserved.',
          ),
          file,
        );
      }
      assert.ok(header.includes('SPDX-License-Identifier: Apache-2.0\n'), file);
    }
  }
});

it('does not add ambient names, modules or standard libraries to an importing program', {
  timeout: 60000,
}, () => {
  using api = new API();
  const root = resolve('test/empty.mts');
  const check = (files: string[], lib: string[], types: string[] = []) => {
    using program = api.createProgram([root, ...files], {
      ...options,
      lib,
      types,
    });
    validate(program);
    const checker = program.getProject().checker;
    const symbols = checker.getSymbolsInScope(
      program.getSourceFile(root)!,
      SymbolFlags.Type | SymbolFlags.Value | SymbolFlags.Namespace,
    );
    const libraries: string[] = [];
    for (const path of program.getSourceFileNames()) {
      const file = program.getSourceFile(path)!;
      if (program.isSourceFileDefaultLibrary(file)) {
        libraries.push(path);
        continue;
      }
      if (!files.includes(path)) {
        libraries.push(path);
        continue;
      }
      assert.strictEqual(isExternalModule(file), true, path);
      assert.strictEqual(file.libReferenceDirectives?.length, 0, path);
      assert.strictEqual(file.typeReferenceDirectives?.length, 0, path);
      assert.strictEqual(file.referencedFiles?.length, 0, path);
    }
    return {
      libraries: libraries.sort(),
      symbols: symbols
        .map((s) => [s.name, s.flags, s.declarations.length])
        .sort(),
      modules: checker
        .getAmbientModules()
        .map((s) => s.name)
        .sort(),
    };
  };
  for (const name of packages) {
    const lib = name === 'node' ? options.lib : ['es2024'];
    const inputs = files(`packages/${name}/dist`).filter((p) =>
      /\.d\.c?ts$/.test(p),
    );
    if (name === 'node')
      inputs.push(
        ...files('packages/node/lines').filter((p) => /\.d\.c?ts$/.test(p)),
      );
    assert.deepStrictEqual(check(inputs, lib), check([], lib), name);
  }
  const combined = outputs.filter((path) => /\.d\.c?ts$/.test(path));
  for (const lib of [options.lib, [...options.lib, 'dom', 'dom.iterable']]) {
    for (const types of [[], ['node']])
      assert.deepStrictEqual(
        check(combined, lib, types),
        check([], lib, types),
      );
  }
});
