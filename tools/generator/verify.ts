/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { deepStrictEqual } from 'node:assert';
import { basename, dirname, join } from 'node:path';
import type { Identifier, SourceFile } from 'typescript/ast';
import {
  isClassDeclaration,
  isFunctionDeclaration,
  isIdentifier,
  isInterfaceDeclaration,
  isModuleDeclaration,
  isNamespaceExportDeclaration,
  isTypeAliasDeclaration,
  isVariableStatement,
} from 'typescript/ast/is';
import type { API, Checker, Symbol as CompilerSymbol } from 'typescript/sync';
import { analyze, type Entry } from './graph.ts';
import { bindingShape, nodeBindings } from './node-bindings.ts';
import { options, validate } from './program.ts';

// Compare within a single checker. TypeScript interns type objects within
// one project, so this catches any, widened primitives and changed overloads.
const verifyFacade = (checker: Checker, file: SourceFile, entry: Entry) => {
  if (!entry.projection) return;
  const ids: Identifier[] = [];
  for (const s of file.statements) {
    if (isVariableStatement(s)) {
      for (const d of s.declarationList.declarations)
        if (isIdentifier(d.name)) ids.push(d.name);
    } else if (
      (isClassDeclaration(s) ||
        isFunctionDeclaration(s) ||
        isInterfaceDeclaration(s) ||
        isTypeAliasDeclaration(s) ||
        isModuleDeclaration(s)) &&
      s.name &&
      isIdentifier(s.name)
    )
      ids.push(s.name);
  }
  const bindings = new Map<string, CompilerSymbol>();
  for (const symbol of checker.getSymbolAtLocation(ids))
    if (symbol) bindings.set(symbol.name, symbol);
  const binding = (name: string) => {
    const result = bindings.get(name);
    if (!result) throw new Error(`Missing binding ${entry.path}#${name}`);
    return result;
  };
  const globals = checker.getDeclaredTypeOfSymbol(binding('Globals'));
  for (const name of ['globalThis', 'globals']) {
    if (checker.getTypeOfSymbol(binding(name)) !== globals)
      throw new Error(`Invalid global object: ${entry.path}#${name}`);
  }
  const scope = checker.getDeclaredTypeOfSymbol(
    binding(entry.projection.scope),
  );
  const members = new Map(
    scope.getProperties().map((member) => [member.name, member]),
  );
  const hostKeys = new Set(['globalThis', ...entry.surface.globals!]);
  const exposed = globals
    .getProperties()
    .filter((property) => hostKeys.has(property.name));
  const expected = exposed.map(
    (member) => members.get(member.name) ?? binding(member.name),
  );
  const actualTypes = checker.getTypeOfSymbol(exposed);
  const expectedTypes = checker.getTypeOfSymbol(expected);
  exposed.forEach((property, i) => {
    const member = members.get(property.name);
    const readonly = member ? checker.isReadonlySymbol(member) : true;
    if (
      actualTypes[i] !== expectedTypes[i] ||
      checker.isReadonlySymbol(property) !== readonly
    )
      throw new Error(
        `Global contract drift in ${entry.path}#${property.name}`,
      );
  });
};

export const verify = (
  api: API,
  probe: string,
  published: Map<string, string>,
  entries: Entry[],
) => {
  using program = api.createProgram([probe], options);
  const profiles = new Map(
    entries.map((entry) => [published.get(entry.path), entry]),
  );
  const allowed = new Set([probe, ...published.values()]);
  for (const entry of entries)
    for (const file of entry.support?.keys() ?? [])
      allowed.add(join(dirname(published.get(entry.path)!), file));
  for (const filename of program.getSourceFileNames()) {
    if (allowed.has(filename)) {
      const input = program.getSourceFile(filename)!;
      const entry = profiles.get(filename);
      // Reject scope changes before checking inferred types. A leaked
      // binding would also alter every keyof typeof globalThis assertion.
      for (const [i, s] of input.statements.entries()) {
        if (
          isNamespaceExportDeclaration(s) ||
          (isModuleDeclaration(s) &&
            ((entry?.projection && i >= entry.projection.statements) ||
              (isIdentifier(s.name) && s.name.text === 'global')))
        )
          throw new Error(
            `Unexpected ambient exposure in ${entry?.path ?? filename}`,
          );
      }
      if (
        input.libReferenceDirectives.length ||
        input.referencedFiles.length ||
        input.typeReferenceDirectives.length
      )
        throw new Error(`Unexpected declaration dependency: ${filename}`);
      continue;
    }
    if (
      !program.isSourceFileDefaultLibrary(program.getSourceFile(filename)!) ||
      !/^lib\.(es\d+|esnext\.(float16|disposable)|decorators)[.]/.test(
        basename(filename),
      )
    )
      throw new Error(`Unexpected declaration dependency: ${filename}`);
  }
  validate(program);
  const checker = program.getProject().checker;
  if (checker.getAmbientModules().length)
    throw new Error('Unexpected ambient modules in generated packages');
  for (const { path, surface, bindingShape: expected } of entries) {
    const file = published.get(path)!;
    const symbol = checker.getSymbolOfSourceFile(file);
    if (!symbol) throw new Error(`Missing emitted module ${path}`);
    const bindings = expected
      ? nodeBindings(checker, symbol, program.getSourceFile(file)!.statements)
      : checker.getExportsOfModule(symbol);
    const actual = bindings.map((s) => s.name).sort();
    if (expected)
      deepStrictEqual(
        bindingShape(checker, bindings),
        expected,
        `Binding drift in ${path}`,
      );
    deepStrictEqual(
      actual,
      [...new Set([...surface.types, ...surface.exports])].sort(),
      path,
    );
  }
  for (const entry of entries)
    if (entry.path.startsWith('node/')) {
      if (
        program.getSourceFile(published.get(entry.path)!)!.text !==
        entry.original
      )
        throw new Error(`Source declaration changed in ${entry.path}`);
    }
  entries = entries.filter((entry) => !entry.path.startsWith('node/'));
  // Bind the emitted modules together. Compare the original declaration
  // ranges only, excluding the generated Web facade and its header.
  const projected = analyze(
    checker,
    entries.map(({ path, surface, projection }) => ({
      path,
      source: surface.source,
      ambient: !!projection,
      projection,
      file: program.getSourceFile(published.get(path)!)!,
    })),
  );
  for (const entry of entries) {
    const { path, surface } = entry;
    const result = projected.get(path)!;
    deepStrictEqual(result.aliases, surface.aliases, `Alias drift in ${path}`);
    deepStrictEqual(
      result.globalTargets,
      surface.globalTargets,
      `Global binding drift in ${path}`,
    );
    deepStrictEqual(
      Object.keys(result.declarations),
      Object.keys(surface.declarations),
      `Declaration drift in ${path}`,
    );
    for (const [name, record] of Object.entries(surface.declarations)) {
      deepStrictEqual(
        result.declarations[name],
        record,
        `Declaration drift in ${path}#${name}`,
      );
    }
    // These adapters preserve the entire input. Check it separately from
    // the graph, whose edges cannot encode literals or primitive types.
    const file = program.getSourceFile(published.get(path)!)!;
    const offset = entry.projection
      ? file.getPositionOfLineAndCharacter(entry.projection.headerLines, 0)
      : 0;
    if (
      !file.text.startsWith(entry.original, offset) ||
      (!entry.projection && file.text !== entry.original)
    )
      throw new Error(`Source declaration changed in ${path}`);
    verifyFacade(checker, file, entry);
  }
};
