/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { deepStrictEqual, ok } from 'node:assert';
import { execFileSync } from 'node:child_process';
import { copyFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { isTypeAliasDeclaration } from 'typescript/ast/is';
import { API } from 'typescript/sync';
import { lineSource, lines } from '../tools/generator/node.ts';
import { node as current } from '../tools/generator/node-source.ts';
import { options, validate } from '../tools/generator/program.ts';

// Independently enumerate the original modules. An omission in collection,
// projection, packaging or the CLI manifest must fail this check.
export const verifyNodePackage = (cwd: string, paths: string[]) => {
  const file = join(cwd, 'module-coverage.mts');
  const imports: string[] = [];
  for (const line of [...lines, undefined]) {
    const node = line ? lineSource(line).node : current;
    const prefix = line ? `v${line}/` : '';
    const local = (id: string) => id.replace(':', `/${prefix}`);
    const pkg = line ? `hostlib-node${line}` : '@hostlib/node';
    const config = { ...options, typeRoots: [join(node.root, '..')] };
    using api = new API();
    using source = api.createProgram([node.index], config);
    validate(source);
    const checker = source.getProject().checker;
    const modules = checker
      .getAmbientModules()
      .map((s) => JSON.parse(s.name) as string)
      .filter((name) => name.startsWith('node:'))
      .sort();
    ok(modules.length);
    deepStrictEqual(
      paths
        .filter(
          (p) =>
            p.startsWith(`node/${prefix}`) &&
            p !== `node/${prefix}globals` &&
            (!!line || !/^node\/v\d+\//.test(p)),
        )
        .sort(),
      modules.map((n) => local(n)),
    );

    const tests = modules.map((name, i) => {
      const path = `${pkg}/${name.slice(5)}`;
      return `type Native${i} = typeof import('${name}'); type Local${i} = typeof import('${path}');`;
    });
    tests.push(`
      type Original = import('node:module').SourceMapPayload;
      type Packed = import('${pkg}/module').SourceMapPayload;
      declare const original: Original, packed: Packed;
      const fromUpstream: Packed = original;
      const toUpstream: Original = packed;
    `);
    writeFileSync(file, tests.join('\n'));
    using comparison = api.createProgram([node.index, file], config);
    validate(comparison);
    const project = comparison.getProject().checker;
    const statements = comparison.getSourceFile(file)!.statements;
    const keys = (index: number) => {
      const declaration = statements[index]!;
      if (!isTypeAliasDeclaration(declaration))
        throw new Error('Invalid type probe');
      const type = project.getTypeAtLocation(declaration.type);
      // Unique symbols are local to their declarations. Keep the symbol name
      // and multiplicity while discarding the compiler's numeric identity.
      return type
        .getProperties()
        .map((p) => p.name.replace(/^(__@.+)@\d+$/, '$1'))
        .sort();
    };
    for (const [i, name] of modules.entries())
      deepStrictEqual(keys(2 * i + 1), keys(2 * i), name);
    imports.push(...modules.map((n) => `import '${pkg}/${n.slice(5)}';`));
    const runtime = join(cwd, 'node-runtime.ts');
    copyFileSync('test/node-runtime.ts', runtime);
    execFileSync(process.execPath, [runtime, pkg], {
      cwd,
      stdio: 'inherit',
    });
  }
  writeFileSync(file, imports.join('\n'));
  return file;
};
