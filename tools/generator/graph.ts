/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import type { Identifier, Node, SourceFile } from 'typescript/ast';
import {
  isClassDeclaration,
  isExportDeclaration,
  isFunctionDeclaration,
  isIdentifier,
  isImportDeclaration,
  isImportTypeNode,
  isInterfaceDeclaration,
  isModuleDeclaration,
  isNamedExports,
  isPropertySignatureDeclaration,
  isTypeAliasDeclaration,
  isTypeOnlyExportDeclaration,
  isVariableStatement,
} from 'typescript/ast/is';
import { isExternalModule } from 'typescript/ast/utils';
import {
  type Checker,
  type Symbol as CompilerSymbol,
  SymbolFlags,
} from 'typescript/sync';

export type Declaration = {
  lines: number[];
  dependencies: string[];
};

export type Surface = {
  source: string;
  types: string[];
  exports: string[];
  globals?: string[];
  aliases: Record<string, string>;
  globalTargets: Record<string, string>;
  declarations: Record<string, Declaration>;
  origins?: Record<string, string[]>;
};

export type Entry = {
  inventory?: import('./inventory.ts').Inventory;
  path: string;
  surface: Surface;
  readonly original: string;
  text: string;
  native?: string;
  support?: Map<string, string>;
  bindingShape?: string[];
  projection?: { statements: number; headerLines: number; scope: string };
};

export type Input = {
  path: string;
  file: SourceFile;
  source: string;
  ambient: boolean;
  projection?: Entry['projection'];
};

const resolve = (checker: Checker, symbol: CompilerSymbol) =>
  symbol.flags & SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol;

type Root = {
  id: string;
  node: Node;
  name: Identifier;
  input: Input;
  key: string;
};

const collect = (input: Input, surface: Surface, roots: Root[]) => {
  const { path, file, source, ambient } = input;
  if (isExternalModule(file) !== (!ambient || !!input.projection))
    throw new Error(`Unexpected module scope: ${source}`);
  if (file.referencedFiles.length || file.typeReferenceDirectives.length)
    throw new Error(`External directive: ${source}`);
  const types = new Set<string>();
  const values = new Set<string>();
  const add = (node: Node, name: Identifier, key = name.text) => {
    if (
      ambient &&
      [
        'Globals',
        'GlobalThis',
        'HostBindings',
        'globals',
        'globalThis',
      ].includes(name.text)
    )
      throw new Error(`Reserved name: ${name.text}`);
    const id = `${path}#${key}`;
    surface.declarations[key] ??= {
      lines: [],
      dependencies: [],
    };
    surface.declarations[key].lines.push(
      file.getLineAndCharacterOfPosition(name.getStart(file)).line +
        1 -
        (input.projection?.headerLines ?? 0),
    );
    roots.push({ id, node, name, input, key });
  };
  const statements = input.projection
    ? file.statements.slice(0, input.projection.statements)
    : file.statements;
  for (const node of statements) {
    if (isVariableStatement(node)) {
      for (const declaration of node.declarationList.declarations) {
        if (!isIdentifier(declaration.name))
          throw new Error('Unsupported binding pattern');
        values.add(declaration.name.text);
        add(declaration, declaration.name);
      }
    } else if (isInterfaceDeclaration(node) || isTypeAliasDeclaration(node)) {
      types.add(node.name.text);
      add(node, node.name);
      if (
        !ambient &&
        isInterfaceDeclaration(node) &&
        node.name.text === 'Globals'
      ) {
        for (const member of node.members) {
          if (
            !isPropertySignatureDeclaration(member) ||
            !isIdentifier(member.name)
          )
            throw new Error(`Unsupported global in ${source}`);
          if (member.name.text === 'globalThis') continue;
          const key = `Globals.${member.name.text}`;
          add(member, member.name, key);
          surface.globalTargets[member.name.text] = `${path}#${key}`;
        }
      }
    } else if (isClassDeclaration(node) && node.name) {
      types.add(node.name.text);
      values.add(node.name.text);
      add(node, node.name);
    } else if (isFunctionDeclaration(node) && node.name) {
      values.add(node.name.text);
      add(node, node.name);
    } else if (
      ambient &&
      isModuleDeclaration(node) &&
      isIdentifier(node.name)
    ) {
      types.add(node.name.text);
      values.add(node.name.text);
      add(node, node.name);
    } else if (
      ambient ||
      !(isImportDeclaration(node) || isExportDeclaration(node))
    ) {
      throw new Error(`Unsupported declaration in ${source} at ${node.pos}`);
    }
  }
  if (ambient) {
    surface.globals = [...values].sort();
    surface.types = [...types].sort();
  }
};

const linkExports = (
  checker: Checker,
  input: Input,
  surface: Surface,
  ids: Map<number, string>,
) => {
  const { path, file } = input;
  const typeOnly = new Set<string>();
  for (const statement of file.statements) {
    if (!isExportDeclaration(statement)) continue;
    if (!statement.exportClause || !isNamedExports(statement.exportClause))
      throw new Error(`Unsupported export in ${path}`);
    for (const specifier of statement.exportClause.elements) {
      if (isTypeOnlyExportDeclaration(specifier))
        typeOnly.add(specifier.name.text);
    }
  }
  const module = checker.getSymbolOfSourceFile(file.fileName);
  if (!module) throw new Error(`Missing module: ${path}`);

  for (const symbol of checker.getExportsOfModule(module)) {
    const name = symbol.name;
    const resolved = resolve(checker, symbol);
    const id = ids.get(resolved.id);
    if (!id) throw new Error(`Unresolved export ${path}#${name}`);
    if (symbol.flags & SymbolFlags.Alias) surface.aliases[name] = id;
    if (
      typeOnly.has(name) ||
      resolved.flags & (SymbolFlags.Type | SymbolFlags.Namespace)
    )
      surface.types.push(name);
    if (!typeOnly.has(name) && resolved.flags & SymbolFlags.Value)
      surface.exports.push(name);
    if (name === 'Globals') {
      surface.globals = checker
        .getDeclaredTypeOfSymbol(resolved)
        .getProperties()
        .map((p) => p.name)
        .filter((n) => n !== 'globalThis')
        .sort();
    }
  }
  surface.types.sort();
  surface.exports.sort();
};

// Compiler symbol IDs are snapshot-local. Keep them inside this function and
// serialize only stable profile-qualified names, never paths or compiler IDs.
export const analyze = (checker: Checker, inputs: Input[]) => {
  const ids = new Map<number, string>();
  const roots: Root[] = [];
  const surfaces = new Map<string, Surface>();
  for (const input of inputs) {
    const { path, source } = input;
    if (surfaces.has(path)) throw new Error(`Duplicate profile ${path}`);
    const surface: Surface = {
      source,
      types: [],
      exports: [],
      aliases: Object.create(null),
      globalTargets: Object.create(null),
      declarations: Object.create(null),
    };
    surfaces.set(path, surface);
    collect(input, surface, roots);
  }
  const symbols = checker.getSymbolAtLocation(roots.map((root) => root.name));
  const keys = new Map<string, number>();
  roots.forEach(({ id }, i) => {
    const symbol = symbols[i];
    if (!symbol) throw new Error(`Unresolved declaration ${id}`);
    if (
      (ids.has(symbol.id) && ids.get(symbol.id) !== id) ||
      (keys.has(id) && keys.get(id) !== symbol.id)
    )
      throw new Error(`Conflicting identity for ${id}`);
    ids.set(symbol.id, id);
    keys.set(id, symbol.id);
  });
  const target = (symbol: CompilerSymbol) =>
    ids.get(resolve(checker, symbol).id);

  for (const input of inputs) {
    if (!input.ambient)
      linkExports(checker, input, surfaces.get(input.path)!, ids);
  }

  // Resolve in bounded IPC batches. Local parameters and property keys with
  // the same spelling as a host declaration must never introduce an edge.
  const edges = new Map<string, Set<string>>();
  const pending: { owner: string; ref: Identifier }[] = [];
  const flush = () => {
    if (!pending.length) return;
    const results = checker.getSymbolAtLocation(
      pending.map((item) => item.ref),
    );
    results.forEach((symbol, i) => {
      if (!symbol) return;
      const dependency = target(symbol);
      if (dependency) edges.get(pending[i]!.owner)!.add(dependency);
    });
    pending.length = 0;
  };
  for (const { id, node, name, input } of roots) {
    if (!edges.has(id)) edges.set(id, new Set());
    const visit = (child: Node): void => {
      if (isIdentifier(child) && child !== name) {
        pending.push({ owner: id, ref: child });
        if (pending.length === 2048) flush();
      }
      child.forEachChild(visit);
    };
    node.forEachChild(visit);
    if (
      !input.ambient &&
      isInterfaceDeclaration(node) &&
      name.text === 'Globals'
    ) {
      const aliases = surfaces.get(input.path)!.globalTargets;
      for (const member of node.members) {
        if (
          !isPropertySignatureDeclaration(member) ||
          !isIdentifier(member.name) ||
          !member.type
        )
          continue;
        if (
          isImportTypeNode(member.type) &&
          member.type.isTypeOf &&
          member.type.qualifier
        ) {
          const symbol = checker.getSymbolAtLocation(member.type.qualifier);
          const binding = symbol && target(symbol);
          if (!binding) throw new Error(`Missing binding ${member.name.text}`);

          aliases[member.name.text] = binding;
        }
      }
    }
  }
  flush();
  for (const { id, key, input } of roots) {
    surfaces.get(input.path)!.declarations[key]!.dependencies = [
      ...edges.get(id)!,
    ].sort();
  }
  return surfaces;
};
