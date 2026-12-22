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
    if (file.endsWith('.js')) {
      expect(text.startsWith(banner()), file).toBe(true);
      continue;
    }
    const header = text.slice(0, text.indexOf('*/'));
    expect(header, file).toContain(' * Adapted from ');
    expect(header, file).toContain(
      ' * Modifications Copyright 2026-present cueaz',
    );
    if (file.includes(`${sep}node${sep}`)) {
      const dependency = file.includes(`${sep}undici${sep}`)
        ? 'undici'
        : 'node';
      const line =
        file.replaceAll(sep, '/').match(/node\/(lines\/\d+\/)/)?.[1] ?? '';
      const notice = `${line}dist/${dependency}-LICENSE.txt`;
      const copyright = readFileSync(`packages/node/${notice}`, 'utf8').match(
        /Copyright .+/,
      )![0];
      expect(header, file).toContain(copyright);
      expect(header, file).toContain(`${dependency}-LICENSE.txt`);
      expect(header, file).toContain('SPDX-License-Identifier: MIT\n');
    } else {
      expect(header, file).toContain(
        'SPDX-License-Identifier: MIT AND Apache-2.0',
      );
    }
  }
  expect(readFileSync('packages/workerd/dist/workerd-LICENSE.txt')).toEqual(
    readFileSync('third_party/workerd/LICENSE'),
  );
  for (const path of [
    'web/dist/dom',
    'workerd/dist/workerd',
    'node/dist/node',
    'node/dist/node-docs',
    'node/dist/undici',
  ])
    expect(readFileSync(`packages/${path}-LICENSE.txt`, 'utf8')).toMatch(
      /Apache License|Permission is hereby granted/,
    );
});

it('does not add ambient names, modules or standard libraries to an importing program', () => {
  using api = new API();
  const root = resolve('test/empty.mts');
  const check = (files: string[], lib: string[]) => {
    using program = api.createProgram([root, ...files], { ...options, lib });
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
      expect(isExternalModule(file), path).toBe(true);
      expect(file.libReferenceDirectives, path).toHaveLength(0);
      expect(file.typeReferenceDirectives, path).toHaveLength(0);
      expect(file.referencedFiles, path).toHaveLength(0);
    }
    return {
      libraries: libraries.sort(),
      symbols: symbols.map((s) => s.name).sort(),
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
}, 30000);
