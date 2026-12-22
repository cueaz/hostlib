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
import { node } from '../tools/generator/node-source.ts';
import { options, validate } from '../tools/generator/program.ts';

// Independently enumerate the original modules. An omission in collection,
// projection, packaging or the CLI manifest must fail this check.
export const verifyNodePackage = (cwd: string, paths: string[]) => {
  using api = new API();
  using source = api.createProgram([node.index], options);
  validate(source);
  const checker = source.getProject().checker;
  const modules = checker
    .getAmbientModules()
    .map((s) => JSON.parse(s.name) as string)
    .filter((name) => name.startsWith('node:'))
    .sort();
  ok(modules.length);
  deepStrictEqual(
    paths.filter((p) => p.startsWith('node/') && p !== 'node/globals').sort(),
    modules.map((n) => n.replace(':', '/')),
  );
  const file = join(cwd, 'module-coverage.mts');
  const tests = modules.map((name, i) => {
    const path = `@hostlib/${name.replace(':', '/')}`;
    return `type Native${i} = typeof import('${name}'); type Local${i} = typeof import('${path}');`;
  });
  writeFileSync(file, tests.join('\n'));
  using comparison = api.createProgram([node.index, file], options);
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
  writeFileSync(
    file,
    modules.map((n) => `import '@hostlib/${n.replace(':', '/')}';`).join('\n'),
  );
  const runtime = join(cwd, 'node-runtime.mjs');
  copyFileSync('test/node-runtime.mjs', runtime);
  execFileSync(process.execPath, [runtime], { cwd, stdio: 'inherit' });
  return file;
};
