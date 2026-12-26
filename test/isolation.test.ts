/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { readdirSync, readFileSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { isExternalModule } from 'typescript/ast/utils';
import { API, SymbolFlags } from 'typescript/sync';
import { expect, it } from 'vitest';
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
    'tools/matrix.ts',
    ...files('tools/release'),
    ...files('apps/cli/src'),
    ...files('test'),
    ...files('tools/generator'),
    'tools/dom/generate.ts',
    'tools/generated.sh',
  ];
  for (const file of sources) {
    if (!/\.(?:[cm]?[jt]s|sh)$/.test(file)) continue;
    const expected = file.endsWith('.sh')
      ? '# Copyright 2026-present cueaz\n# SPDX-License-Identifier: MIT'
      : banner();
    const text = readFileSync(file, 'utf8').replace(/^#!.*\n/, '');
    expect(text.startsWith(expected), file).toBe(true);
  }
});

it('keeps upstream notices and marks generated code consistently', () => {
  for (const file of outputs.filter((name) => /\.(?:js|cts|ts)$/.test(name))) {
    const text = readFileSync(file, 'utf8');
    if (file.endsWith('.js') || /environment\.d\.c?ts$/.test(file)) {
      expect(text.startsWith(banner()), file).toBe(true);
      continue;
    }
    const header = text.slice(0, text.indexOf('*/'));
    expect(header, file).toContain(' * Adapted by hostlib from ');
    expect(header, file).not.toContain('cueaz');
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
      expect(header, file).toContain(copyright);
      expect(header, file).toContain(`dist/LICENSES/${dependency}.txt`);
      expect(header, file).toContain('SPDX-License-Identifier: MIT\n');
    } else {
      const worker = file.includes(`${sep}workerd${sep}`);
      const name = worker ? 'workerd' : 'dom';
      expect(header, file).toContain(
        `See dist/LICENSES/${name}.txt in the package.`,
      );
      if (worker) {
        expect(text, file).toContain(
          'Copyright (c) Cloudflare. All rights reserved.',
        );
        expect(text, file).toContain(
          'Copyright (c) Microsoft Corporation. All rights reserved.',
        );
      }
      expect(header, file).toContain('SPDX-License-Identifier: Apache-2.0\n');
    }
  }
});

it('does not add ambient names, modules or standard libraries to an importing program', () => {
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
      expect(isExternalModule(file), path).toBe(true);
      expect(file.libReferenceDirectives, path).toHaveLength(0);
      expect(file.typeReferenceDirectives, path).toHaveLength(0);
      expect(file.referencedFiles, path).toHaveLength(0);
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
    expect(check(inputs, lib), name).toEqual(check([], lib));
  }
  const combined = outputs.filter((path) => /\.d\.c?ts$/.test(path));
  for (const lib of [options.lib, [...options.lib, 'dom', 'dom.iterable']]) {
    for (const types of [[], ['node']])
      expect(check(combined, lib, types)).toEqual(check([], lib, types));
  }
}, 60000);
