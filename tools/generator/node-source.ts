/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { readFileSync } from 'node:fs';
import { dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Declaration, Node } from 'typescript/ast';
import {
  isExpressionWithTypeArguments,
  isFunctionDeclaration,
  isInterfaceDeclaration,
  isTypeAliasDeclaration,
  isTypeQueryNode,
  isTypeReferenceNode,
  isUnionTypeNode,
  isVariableDeclaration,
} from 'typescript/ast/is';
import {
  type API,
  type Checker,
  type Symbol as HostSymbol,
  SymbolFlags,
} from 'typescript/sync';
import { options, validate } from './program.ts';

const pkg = import.meta.resolve('@types/node/package.json');
const metadata = JSON.parse(readFileSync(new URL(pkg), 'utf8'));
const index = fileURLToPath(new URL(metadata.types, pkg));
export const nodeVersion = metadata.version as string;
const source = (node: Node) =>
  relative(dirname(index), node.getSourceFile().fileName).replaceAll('\\', '/');
const location = (node: Node) =>
  `${source(node)}:${node.getSourceFile().getLineAndCharacterOfPosition(node.getStart()).line + 1}`;
const resolve = (checker: Checker, symbol: HostSymbol) =>
  symbol.flags & SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol;

const moduleSymbols = (checker: Checker, name: string) => {
  const module = checker
    .getAmbientModules()
    .find((item) => item.name === JSON.stringify(name));
  if (!module) throw new Error(`Missing native module ${name}`);
  const symbols = new Map(
    checker.getExportsOfModule(module).map((symbol) => [symbol.name, symbol]),
  );
  return (key: string) => {
    const symbol = symbols.get(key);
    if (!symbol) throw new Error(`Missing upstream export ${name}#${key}`);
    return resolve(checker, symbol);
  };
};

const nodes = (symbol: HostSymbol) =>
  symbol.declarations.map((handle) => {
    const node = handle.resolve();
    if (!node) throw new Error(`Missing declaration for ${symbol.name}`);
    return node;
  });

type Root = { symbol: HostSymbol; value: boolean };

// Follow actual type references, including aliases and merged declarations.
// The selected roots are policy. No signature, overload or encoding list is
// maintained here. Private helpers remain local to the generated module.
const render = (
  checker: Checker,
  roots: Root[],
  external = new Map<number, string>(),
) => {
  const seen = new Map<string, number>();
  const imports = new Set<string>();
  const pending = new Set(roots.map((root) => root.symbol));
  const chunks: string[] = [];
  const origins: Record<string, string[]> = Object.create(null);
  const values = new Set(
    roots.filter((root) => root.value).map((root) => root.symbol.id),
  );
  const emit = (node: Declaration) => {
    const edits: { start: number; end: number; value: string }[] = [];
    const refs: Node[] = [];
    const visit = (part: Node): void => {
      if (isTypeReferenceNode(part)) refs.push(part.typeName);
      if (isExpressionWithTypeArguments(part)) refs.push(part.expression);
      if (isTypeQueryNode(part)) refs.push(part.exprName);
      part.forEachChild(visit);
    };
    visit(node);
    const symbols = checker.getSymbolAtLocation(refs);
    for (const [i, ref] of refs.entries()) {
      const raw = symbols[i];
      if (!raw)
        throw new Error(`Unresolved ${ref.getText()} at ${location(node)}`);
      const symbol = resolve(checker, raw);
      if (symbol.flags & SymbolFlags.TypeParameter) continue;
      const definition = nodes(symbol)[0];
      if (!definition || source(definition).startsWith('../')) continue;
      const name = symbol.name;
      const shared = external.get(symbol.id);
      if (shared) imports.add(shared);
      else if (
        (name === 'FileHandle' &&
          source(node) === 'fs/promises.d.ts' &&
          isFunctionDeclaration(node) &&
          node.name?.text === 'readFile') ||
        (name === 'AbortSignal' &&
          source(node) === 'events.d.ts' &&
          isInterfaceDeclaration(node) &&
          node.name.text === 'Abortable')
      ) {
        // Only narrow known input unions. A changed upstream shape must be
        // reviewed before we can safely drop either alternative.
        const union = ref.parent?.parent;
        const file = name === 'FileHandle';
        const expected = file
          ? 'PathLike | FileHandle'
          : 'AbortSignal | undefined';
        if (!union || !isUnionTypeNode(union) || union.getText() !== expected)
          throw new Error(`Unsupported input union at ${location(node)}`);
        edits.push({
          start: union.getStart(),
          end: union.end,
          value: union.types[file ? 0 : 1]!.getText(),
        });
        continue;
      } else pending.add(symbol);
      if (name !== ref.getText())
        edits.push({ start: ref.getStart(), end: ref.end, value: name });
    }
    const start = node.getStart();
    let text = node.getText();
    for (const edit of edits.sort((a, b) => b.start - a.start))
      text =
        text.slice(0, edit.start - start) +
        edit.value +
        text.slice(edit.end - start);
    const indent = node
      .getSourceFile()
      .getLineAndCharacterOfPosition(start).character;
    const trivia = node
      .getFullText()
      .slice(0, start - node.getFullStart())
      .trim();
    const restricted =
      isFunctionDeclaration(node) && node.name?.text === 'readFile';
    const doc = restricted
      ? '/** Reads a path, Buffer or file URL. Open handles and abort signals are excluded. */\n'
      : trivia.startsWith('/**')
        ? `${trivia}\n`
        : '';
    const prefix = isVariableDeclaration(node)
      ? 'declare const '
      : isFunctionDeclaration(node)
        ? 'declare '
        : '';
    return (
      doc +
      prefix +
      text.replace(/^export /, '') +
      (isVariableDeclaration(node) ? ';' : '')
    ).replaceAll(`\n${' '.repeat(indent)}`, '\n');
  };
  for (const symbol of pending) {
    const name = symbol.name;
    if (seen.has(name))
      throw new Error(`Conflicting upstream declarations for ${name}`);
    seen.set(name, symbol.id);
    const declarations = nodes(symbol).filter(
      (node) => !isVariableDeclaration(node) || values.has(symbol.id),
    );
    if (!declarations.length) throw new Error(`Empty declaration for ${name}`);
    origins[name] = declarations.map(location);
    for (const node of declarations) {
      if (
        !isFunctionDeclaration(node) &&
        !isVariableDeclaration(node) &&
        !isInterfaceDeclaration(node) &&
        !isTypeAliasDeclaration(node)
      )
        throw new Error(`Unsupported declaration at ${location(node)}`);
      chunks.push(emit(node));
    }
  }
  const names = (value: boolean) =>
    roots
      .filter((root) => root.value === value)
      .map((root) => root.symbol.name)
      .sort();
  const header = imports.size
    ? [`import type { ${[...imports].sort().join(', ')} } from '../buffer.js';`]
    : [];
  const text = [
    ...header,
    ...chunks,
    `export { ${names(true).join(', ')} };`,
    ...(names(false).length
      ? [`export type { ${names(false).join(', ')} };`]
      : []),
  ].join('\n\n');
  return { text, origins };
};

export const nodeSources = (api: API) => {
  using program = api.createProgram([index], { ...options, lib: ['esnext'] });
  validate(program);
  const checker = program.getProject().checker;
  const buffer = moduleSymbols(checker, 'node:buffer');
  const fs = moduleSymbols(checker, 'node:fs/promises');
  const global = (name: string) => {
    const symbol = checker.resolveName(
      name,
      SymbolFlags.Type | SymbolFlags.Value | SymbolFlags.Namespace,
    );
    if (!symbol) throw new Error(`Missing global ${name}`);
    return symbol;
  };
  const roots = [
    ...[
      'Buffer',
      'isAscii',
      'isUtf8',
      'transcode',
      'constants',
      'kMaxLength',
      'kStringMaxLength',
    ].map((name) => ({ symbol: buffer(name), value: true })),
    ...[
      'BufferView',
      'NonSharedBuffer',
      'AllowSharedBuffer',
      'TranscodeEncoding',
    ].map((name) => ({ symbol: buffer(name), value: false })),
    { symbol: global('BufferEncoding'), value: false },
  ];
  if (global('Buffer').id !== buffer('Buffer').id)
    throw new Error('Node Buffer alias changed');
  const shared = new Map(roots.map(({ symbol }) => [symbol.id, symbol.name]));
  const process = checker.getTypeOfSymbol(global('process'));
  const members = ['cwd', 'version'].flatMap((name) => {
    const property = checker.getPropertyOfType(process, name);
    if (!property) throw new Error(`Missing process.${name}`);
    return nodes(property);
  });
  return {
    'node/buffer': render(checker, roots),
    'node/fs/promises': render(
      checker,
      [{ symbol: fs('readFile'), value: true }],
      shared,
    ),
    'node/globals': {
      text: `export type { Buffer } from './buffer.js';
export interface Globals {
  readonly globalThis: Globals;
  readonly Buffer: typeof import('./buffer.js').Buffer;
  readonly process: { ${members.map((node) => node.getText()).join(' ')} };
}
export declare const globals: Globals;`,
      origins: { 'Globals.process': members.map(location) },
    },
  };
};
