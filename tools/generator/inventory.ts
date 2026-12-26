/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { deepStrictEqual, ok } from 'node:assert';
import { createHash } from 'node:crypto';
import type { Node, SourceFile, Statement } from 'typescript/ast';
import {
  isClassDeclaration,
  isFunctionDeclaration,
  isIdentifier,
  isInterfaceDeclaration,
  isModuleDeclaration,
  isStringLiteral,
  isTypeAliasDeclaration,
  isVariableStatement,
} from 'typescript/ast/is';
import { type Program, SymbolFlags } from 'typescript/sync';
import type { Entry } from './graph.ts';

type Status = 'emitted' | 'aliased' | 'transformed' | 'excluded';
export type RecordItem = {
  status: Status;
  reason?: string;
  signature: string;
  lines: number[];
};
export type Inventory = Record<string, RecordItem>;

export const record = (
  items: Inventory,
  id: string,
  status: Status,
  nodes: readonly Node[],
  reason?: string,
) => {
  if (status === 'excluded' && !reason)
    throw new Error(`Unexplained exclusion: ${id}`);
  if (Object.hasOwn(items, id)) throw new Error(`Duplicate decision: ${id}`);
  const signature = createHash('sha256');
  for (const node of nodes) signature.update(node.getText()).update('\0');
  items[id] = {
    status,
    ...(reason ? { reason } : {}),
    signature: signature.digest('hex'),
    lines: nodes.map(
      (n) =>
        n.getSourceFile().getLineAndCharacterOfPosition(n.getStart()).line + 1,
    ),
  };
};

export const append = (map: Map<string, Node[]>, key: string, n: Node) => {
  const list = map.get(key) ?? [];
  list.push(n);
  map.set(key, list);
};

// Enumerate the unmodified input separately from graph.ts. An interface
// and a constructor with the same spelling are two independent decisions.
export const globalDeclarations = (
  statements: readonly Statement[],
  path: string,
) => {
  const all = new Map<string, Node[]>();
  for (const s of statements) {
    if (isVariableStatement(s)) {
      for (const d of s.declarationList.declarations)
        append(all, `global:${d.name.getText()}`, d);
      continue;
    }
    if (isModuleDeclaration(s) && isStringLiteral(s.name))
      throw new Error(`Unexpected ambient module in ${path}`);
    if (
      isClassDeclaration(s) ||
      isFunctionDeclaration(s) ||
      isModuleDeclaration(s) ||
      isInterfaceDeclaration(s) ||
      isTypeAliasDeclaration(s)
    ) {
      if (!s.name || !isIdentifier(s.name))
        throw new Error('Unsupported global name');
      if (!isFunctionDeclaration(s)) append(all, `type:${s.name.text}`, s);
      if (!isInterfaceDeclaration(s) && !isTypeAliasDeclaration(s))
        append(all, `global:${s.name.text}`, s);
    } else throw new Error(`Unclassified input at ${path}:${s.getStart()}`);
  }
  return all;
};

export const auditGlobals = (
  file: SourceFile,
  entry: Entry,
  available?: Set<string>,
) => {
  // auditWorker checks the native modules in the original workerd input.
  const all = globalDeclarations(
    file.statements.filter(
      (s) => !(isModuleDeclaration(s) && isStringLiteral(s.name)),
    ),
    entry.path,
  );
  const items: Inventory = {};
  for (const [key, nodes] of all) {
    const name = key.slice(key.indexOf(':') + 1);
    const type = key.startsWith('type:');
    const missing = !type && available && !available.has(name);
    const actual = (
      type ? entry.surface.types : entry.surface.globals!
    ).includes(name);
    if (actual === !!missing)
      throw new Error(`Global coverage drift: ${entry.path}#${key}`);
    record(
      items,
      key,
      missing ? 'excluded' : type ? 'emitted' : 'transformed',
      nodes,
      missing ? 'Unavailable in the selected runtime' : undefined,
    );
  }
  entry.inventory = items;
};

export const auditWorker = (
  program: Program,
  entries: Entry[],
  workers: string[],
) => {
  const checker = program.getProject().checker;
  const byName = new Map(entries.map((e) => [e.native ?? 'assets:*', e]));
  for (const mod of checker.getAmbientModules()) {
    const id = JSON.parse(mod.name) as string;
    const entry = byName.get(id);
    if (!entry) throw new Error(`Missing worker module: ${id}`);
    byName.delete(id);
    const items: Inventory = {};
    const expectedTypes: string[] = [];
    const expectedValues: string[] = [];
    for (const exported of checker.getExportsOfModule(mod)) {
      const name = exported.name;
      const alias = !!(exported.flags & SymbolFlags.Alias);
      const symbol = alias ? checker.getAliasedSymbol(exported) : exported;
      const nodes = symbol.declarations.map((d) => d.resolve()!);
      ok(nodes.length, `Missing declaration: ${id}#${name}`);
      const status = alias
        ? 'aliased'
        : id === 'cloudflare:workers'
          ? 'transformed'
          : 'emitted';
      if (id === 'assets:*') {
        ok(entry.text.includes(`readonly ${nodes[0]!.getText()};`), name);
        record(
          items,
          `member:${name}`,
          'transformed',
          nodes,
          'AssetModule property',
        );
        continue;
      }
      if (symbol.flags & (SymbolFlags.Type | SymbolFlags.Namespace)) {
        expectedTypes.push(name);
        record(items, `type:${name}`, status, nodes);
      }
      if (symbol.flags & SymbolFlags.Value) {
        const missing = id === 'cloudflare:workers' && !workers.includes(name);
        if (!missing) expectedValues.push(name);
        record(
          items,
          `value:${name}`,
          missing ? 'excluded' : status,
          nodes,
          missing ? 'Unavailable in the selected runtime' : undefined,
        );
      }
      if (!items[`type:${name}`] && !items[`value:${name}`])
        throw new Error(`Unsupported binding: ${id}#${name}`);
      if (id !== 'cloudflare:workers') {
        for (const n of nodes)
          ok(
            entry.text.includes(n.getText()),
            `Modified declaration: ${id}#${name}`,
          );
      }
    }
    if (id === 'cloudflare:workers')
      for (const name of workers.sort()) {
        if (!items[`value:${name}`])
          record(
            items,
            `runtime:${name}`,
            'excluded',
            [],
            'Runtime value has no upstream value declaration',
          );
      }
    deepStrictEqual(
      entry.surface.types,
      id === 'assets:*' ? ['AssetModule'] : expectedTypes.sort(),
      `${id} types`,
    );
    deepStrictEqual(
      entry.surface.exports,
      expectedValues.sort(),
      `${id} values`,
    );
    entry.inventory = items;
  }
  deepStrictEqual([...byName.keys()], [], 'Unknown worker outputs');
};
