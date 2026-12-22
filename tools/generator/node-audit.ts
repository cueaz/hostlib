/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { deepStrictEqual, ok } from 'node:assert';
import type { Node, Statement } from 'typescript/ast';
import {
  isExportDeclaration,
  isModuleBlock,
  isModuleDeclaration,
  isStringLiteral,
  isVariableStatement,
} from 'typescript/ast/is';
import { isExternalModule } from 'typescript/ast/utils';
import type { API, Program } from 'typescript/sync';
import type { Entry } from './graph.ts';
import { append, record } from './inventory.ts';
import { forwarders, polyfill, repeatedGlobal } from './node-source.ts';

// Match each input unit to the tail of its emitted file. The only permitted
// additions before that range are adapter imports and the private scope.
export const auditNodeFiles = (
  api: API,
  program: Program,
  entries: Entry[],
  nodeRoot: string,
  undiciRoot: string,
) => {
  const aliases = forwarders(program);
  const checker = program.getProject().checker;
  const modules = new Map(
    checker.getAmbientModules().map((m) => [JSON.parse(m.name) as string, m]),
  );
  const names = (id: string) => {
    const symbol = modules.get(id);
    ok(symbol, `Missing module ${id}`);
    return checker
      .getExportsOfModule(symbol)
      .map((v) => v.name)
      .sort();
  };
  const files = new Map<string, Statement[]>();
  const globals = entries.find((e) => e.path === 'node/globals')!;
  const items = globals.inventory!;
  const add = (key: string, statements: readonly Statement[]) =>
    files.set(key, [...(files.get(key) ?? []), ...statements]);
  for (const path of program.getSourceFileNames()) {
    const file = program.getSourceFile(path)!;
    if (program.isSourceFileDefaultLibrary(file)) continue;
    const undici = path.startsWith(`${undiciRoot}/`);
    const relative = path
      .slice((undici ? undiciRoot : nodeRoot).length + 1)
      .replace(/\.d\.ts$/, '');
    for (const s of file.statements) {
      if (!isExternalModule(file) && repeatedGlobal(program, s)) {
        record(
          items,
          `duplicate:${s.getText()}`,
          'aliased',
          [s],
          'global augmentation',
        );
        continue;
      }
      if (!undici && polyfill(relative, s)) {
        record(
          items,
          `compatibility:${s.getText()}`,
          'excluded',
          [s],
          'ESNext intrinsic',
        );
        continue;
      }
      if (isModuleDeclaration(s) && isStringLiteral(s.name)) {
        const id = s.name.text;
        if (!s.body || !isModuleBlock(s.body))
          throw new Error(`Unsupported module ${id}`);
        if (!aliases.has(id)) add(id.replace(/^node:/, ''), s.body.statements);
        else {
          const other = id.startsWith('node:') ? id.slice(5) : `node:${id}`;
          deepStrictEqual(names(id), names(other), `Alias drift: ${id}`);
          record(items, `module:${id}`, 'aliased', [s], other);
        }
      } else
        add(
          undici
            ? `_internal/undici/${relative}`
            : !isExternalModule(file)
              ? '_internal/scope'
              : `_internal/${relative}`,
          [s],
        );
    }
  }
  const normalize = (node: Statement) =>
    node
      .getText()
      .replace(
        /^(?:export\s+)?(?:declare\s+)?(?:global|module "[^"]+\.cjs")\s*\{/,
        'global {',
      )
      .replace(/^(?:export\s+)?(?:declare\s+)?/, '')
      .replace(
        /(\bfrom\s*|\bimport\s+|\b(?:import|require)\s*\(\s*)["'][^"']+["']/g,
        '$1<module>',
      );
  for (const [key, statements] of files) {
    const module = entries.find((e) => e.path === `node/${key}`);
    const text = module?.text ?? globals.support?.get(`${key}.d.cts`);
    ok(text, `Unmapped file ${key}`);
    using parsed = api.createSourceFile(`${key}.d.cts`, text);
    const out = parsed.sourceFile.statements;
    ok(out.length >= statements.length, `Missing declaration in ${key}`);
    const internal = new Map<string, Node[]>();
    for (const [i, s] of statements.entries()) {
      const target = out[out.length - statements.length + i]!;
      if (normalize(s) !== normalize(target))
        throw new Error(`Source mismatch ${key}:${s.getStart()}`);
      const name =
        'name' in s && s.name
          ? (s.name as Node).getText()
          : isVariableStatement(s)
            ? s.declarationList.declarations
                .map((d) => d.name.getText())
                .join(',')
            : isExportDeclaration(s)
              ? 'exports'
              : 'support';
      append(internal, `source:${key}#${name}`, s);
    }
    for (const [id, nodes] of internal)
      record(module?.inventory ?? items, id, 'transformed', nodes);
  }
};
