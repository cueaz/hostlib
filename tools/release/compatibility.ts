/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { FunctionDeclaration, Node } from 'typescript/ast';
import {
  isFunctionDeclaration,
  isInterfaceDeclaration,
  isModuleBlock,
  isModuleDeclaration,
  isPropertySignatureDeclaration,
  isUnionTypeNode,
} from 'typescript/ast/is';
import { API, type Checker, SymbolFlags } from 'typescript/sync';
import type { Inventory } from '../generator/inventory.ts';
import { resolveSymbol } from '../generator/node-bindings.ts';
import { options, validate } from '../generator/program.ts';

type Profiles = Record<string, Inventory>;
export const compareCoverage = (old: Profiles, next: Profiles) => {
  const issues: string[] = [];
  let added = false;
  for (const [path, records] of Object.entries(old)) {
    if (!next[path]) issues.push(path);
    for (const [key, a] of Object.entries(records)) {
      const b = next[path]?.[key];
      if (
        !b ||
        a.status !== b.status ||
        a.reason !== b.reason ||
        (a.signature !== b.signature && a.status === 'excluded')
      )
        issues.push(`${path}#${key}`);
    }
  }
  for (const [path, records] of Object.entries(next)) {
    for (const [key, item] of Object.entries(records))
      if (!old[path]?.[key]) {
        if (item.status === 'excluded') issues.push(`${path}#${key}`);
        else added = true;
      }
  }
  return { issues, added };
};

// A new primitive in a function input is compatible only if the old input
// still assigns to the new one and overload selection cannot change the result.
// Reconstruct the original declaration to catch all other simultaneous edits.
const widerInputs = (checker: Checker, old: Node, next: Node) => {
  const collect = (root: Node) => {
    const functions: FunctionDeclaration[] = [];
    const visit = (node: Node) => {
      if (isFunctionDeclaration(node)) functions.push(node);
      else if (
        isModuleDeclaration(node) &&
        node.body &&
        isModuleBlock(node.body)
      )
        for (const statement of node.body.statements) visit(statement);
    };
    visit(root);
    return functions;
  };
  const source = collect(old),
    target = collect(next);
  if (!source.length || source.length !== target.length) return false;
  let text = next.getText();
  for (const [i, fn] of [...source.entries()].reverse()) {
    const candidate = target[i]!;
    if (fn.getText() === candidate.getText()) continue;
    if (
      !fn.name ||
      !fn.type ||
      candidate.parameters.length !== fn.parameters.length
    )
      return false;
    const symbol = checker.getSymbolAtLocation(fn.name);
    if (
      !symbol ||
      symbol.declarations.some((handle) => {
        const node = handle.resolve();
        return (
          !node ||
          (isFunctionDeclaration(node) &&
            node.type?.getText() !== fn.type?.getText())
        );
      })
    )
      return false;
    for (const [index, parameter] of [...fn.parameters.entries()].reverse()) {
      const a = parameter.type,
        b = candidate.parameters[index]?.type;
      if (a?.getText() === b?.getText()) continue;
      if (!a || !b || !isUnionTypeNode(b)) return false;
      const oldTypes = new Set(
        (isUnionTypeNode(a) ? a.types : [a]).map((t) => t.getText()),
      );
      for (const type of b.types)
        if (
          !oldTypes.delete(type.getText()) &&
          !['number', 'string', 'boolean', 'bigint', 'symbol'].includes(
            type.getText(),
          )
        )
          return false;
      if (
        oldTypes.size ||
        !checker.isTypeAssignableTo(
          checker.getTypeAtLocation(a),
          checker.getTypeAtLocation(b),
        )
      )
        return false;
      text =
        text.slice(0, b.getStart() - next.getStart()) +
        a.getText() +
        text.slice(b.end - next.getStart());
    }
  }
  return text === old.getText();
};

// Keep the baseline and candidate in the same checker. TypeScript's structural
// assignability alone misses overload order, readonly and optionality changes.
export const compareDeclarations = (previous: string, current: string) => {
  const files = (dir: string) =>
    readdirSync(dir, { recursive: true, encoding: 'utf8' })
      .filter((name) => /\.d\.c?ts$/.test(name))
      .sort();
  const old = files(previous),
    next = files(current);
  if (!old.length || !next.length) throw new Error('Empty declaration tree');
  const issues: string[] = [];
  let added = next.some((file) => !old.includes(file));
  using api = new API();
  using program = api.createProgram(
    [
      ...old.map((f) => join(previous, f)),
      ...next.map((f) => join(current, f)),
    ],
    options,
  );
  validate(program);
  const checker = program.getProject().checker;
  const exportsOf = (file: string) => {
    const module = checker.getSymbolOfSourceFile(file);
    if (!module) throw new Error(`Not a module: ${file}`);
    return new Map(
      checker
        .getExportsOfModule(module)
        .map((s) => [s.name, resolveSymbol(checker, s)]),
    );
  };
  for (const file of old) {
    const a = join(previous, file),
      b = join(current, file);
    if (!existsSync(b)) {
      issues.push(file);
      continue;
    }
    if (readFileSync(a).equals(readFileSync(b))) continue;
    const before = program.getSourceFile(a)!.statements,
      after = program.getSourceFile(b)!.statements;
    const remaining = new Set(after);
    const exact = new Map<string, (typeof after)[number][]>();
    for (const s of after) {
      const key = s.getText();
      const group = exact.get(key) ?? [];
      group.push(s);
      exact.set(key, group);
    }
    const changed = new Set<string>();
    let last = -1;
    for (const [index, s] of before.entries()) {
      const match = exact.get(s.getText())?.shift();
      if (match) {
        if (match.getStart() < last)
          issues.push(`${file} reordered declarations`);
        last = match.getStart();
        remaining.delete(match);
        continue;
      }
      const corresponding = after[index];
      if (
        corresponding &&
        remaining.has(corresponding) &&
        corresponding.getStart() > last &&
        widerInputs(checker, s, corresponding)
      ) {
        remaining.delete(corresponding);
        last = corresponding.getStart();
        added = true;
        continue;
      }
      if (isInterfaceDeclaration(s)) {
        const name = s.name.text;
        const other = [...remaining].find(
          (t) => isInterfaceDeclaration(t) && t.name.text === name,
        );
        if (other && isInterfaceDeclaration(other)) {
          const header = (n: typeof s) =>
            n
              .getText()
              .slice(
                0,
                n.members[0]?.getStart() !== undefined
                  ? n.members[0].getStart() - n.getStart()
                  : n.getText().lastIndexOf('}'),
              )
              .trimEnd();
          const members = new Set(s.members.map((m) => m.getText()));
          const prior = other.members.filter((m) => members.has(m.getText()));
          if (
            header(s) === header(other) &&
            prior.length === s.members.length &&
            prior.every((m, i) => m.getText() === s.members[i]!.getText()) &&
            other.members.every(
              (m) =>
                members.has(m.getText()) ||
                (isPropertySignatureDeclaration(m) &&
                  /^\s*\?/.test(m.getText().slice(m.name.end - m.getStart()))),
            )
          ) {
            changed.add(name);
            remaining.delete(other);
            added = true;
            continue;
          }
        }
      }
      issues.push(`${file}:${s.getStart()} changed declaration`);
    }
    const original = exportsOf(a),
      candidate = exportsOf(b);
    for (const [name, symbol] of original) {
      const replacement = candidate.get(name);
      if (!replacement || replacement.flags !== symbol.flags) {
        issues.push(`${file}#${name}`);
        continue;
      }
      if (!changed.has(name) || !(symbol.flags & SymbolFlags.Type)) continue;
      const from = checker.getDeclaredTypeOfSymbol(symbol),
        to = checker.getDeclaredTypeOfSymbol(replacement);
      if (
        !checker.isTypeAssignableTo(from, to) ||
        !checker.isTypeAssignableTo(to, from)
      )
        issues.push(`${file}#${name} incompatible`);
    }
    for (const statement of remaining) {
      const name =
        'name' in statement
          ? (statement.name as Node | undefined)?.getText()
          : undefined;
      if (!name || original.has(name) || !candidate.has(name))
        issues.push(`${file}:${statement.getStart()} unclassified addition`);
      else added = true;
    }
  }
  return { issues, added };
};
