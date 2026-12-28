/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { deepStrictEqual, ok, strictEqual } from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { FunctionDeclaration, Node, Statement } from 'typescript/ast';
import {
  isFunctionDeclaration,
  isInterfaceDeclaration,
  isModuleBlock,
  isModuleDeclaration,
  isPropertySignatureDeclaration,
  isUnionTypeNode,
  isVariableStatement,
} from 'typescript/ast/is';
import { API, type Checker, SymbolFlags } from 'typescript/sync';
import {
  globalDeclarations,
  type Inventory,
  record,
} from '../generator/inventory.ts';
import { resolveSymbol } from '../generator/node-bindings.ts';
import { options, validate } from '../generator/program.ts';

type Profiles = Record<string, Inventory>;

// A declared class can exist solely in type space on a particular date.
// The inventory test probes every binding independently in the native VM.
export const typeOnlyWorker = (
  path: string,
  key: string,
  records: Inventory,
) => {
  const value = records[key];
  const type = records[`type:${key.slice(7)}`];
  return (
    path === 'workerd/globals' &&
    key.startsWith('global:') &&
    value?.status === 'excluded' &&
    value.reason === 'Unavailable in the selected runtime' &&
    type?.status === 'emitted' &&
    type.signature === value.signature
  );
};

const promoted = (path: string, key: string, old: Inventory, next: Inventory) =>
  typeOnlyWorker(path, key, old) &&
  next[key]?.status === 'transformed' &&
  !next[key]?.reason;

export const compareCoverage = (old: Profiles, next: Profiles) => {
  const issues: string[] = [];
  let added = false;
  for (const [path, records] of Object.entries(old)) {
    if (!next[path]) issues.push(path);
    for (const [key, a] of Object.entries(records)) {
      const b = next[path]?.[key];
      if (b && promoted(path, key, records, next[path]!)) {
        added = true;
        continue;
      }
      if (
        typeOnlyWorker(path, key, records) &&
        next[path] &&
        typeOnlyWorker(path, key, next[path]!)
      )
        continue;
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
        if (item.status === 'excluded' && !typeOnlyWorker(path, key, records))
          issues.push(`${path}#${key}`);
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

// Compare the full merged declaration, including overload order, against
// signatures collected from the original input before projection. A change
// in the same file or even the same symbol is insufficient evidence.
type Evidence = {
  prefix: string;
  before: Profiles;
  after: Profiles;
  changes: Set<string>;
};

// The adapter copies the full ambient input and appends a small facade.
// Recompute every source fingerprint from the published module. Validate the
// two generated lists independently and compare the remaining facade exactly.
const ambientContract = (
  statements: readonly Statement[],
  profile: string,
  inventory: Inventory,
) => {
  const offset = statements.findIndex(
    (s) => isInterfaceDeclaration(s) && s.name.text === 'HostBindings',
  );
  ok(offset > 0, `Missing bindings in ${profile}`);
  const all = globalDeclarations(statements.slice(0, offset), profile);
  const observed: Inventory = {};
  for (const [id, nodes] of all) {
    record(observed, id, 'emitted', nodes);
    strictEqual(
      observed[id]!.signature,
      inventory[id]?.signature,
      `Source mismatch: ${profile}#${id}`,
    );
  }
  deepStrictEqual(
    [...all.keys()].sort(),
    Object.keys(inventory).sort(),
    profile,
  );
  const names = (prefix: string) =>
    Object.keys(inventory)
      .filter(
        (id) => id.startsWith(prefix) && inventory[id]!.status !== 'excluded',
      )
      .map((id) => id.slice(prefix.length))
      .sort();
  const tail = statements.slice(offset).map((s) => s.getText());
  strictEqual(
    tail.shift(),
    [
      'interface HostBindings {',
      '  readonly globalThis: Globals;',
      ...names('global:').map((n) => `  readonly ${n}: typeof ${n};`),
      '}',
    ].join('\n'),
    profile,
  );
  // Older snapshots use a single line. Check both spellings against the
  // independent inventory, including order and the exact set of exported names.
  const exports = tail.pop();
  const types = names('type:');
  const legacy = `export type { Globals, ${types.join(', ')} };`;
  const lines = ['Globals', ...types].map((name) => `  ${name},`);
  if (exports !== legacy) {
    strictEqual(exports, ['export type {', ...lines, '};'].join('\n'), profile);
  }

  return tail;
};

const nameOf = (s: Node) =>
  'name' in s ? (s.name as Node | undefined)?.getText() : undefined;

const signatures = (
  statements: readonly Node[],
  name: string,
  node: boolean,
) => {
  const texts = statements
    .filter((s) => nameOf(s) === name)
    .map((s) => s.getText());
  const hash = (values: string[]) => {
    const digest = createHash('sha256');
    for (const value of values) digest.update(value).update('\0');
    return digest.digest('hex');
  };
  const result = new Set([hash(texts)]);
  if (node)
    result.add(hash(texts.map((text) => text.replace(/^declare /, ''))));
  return result;
};

const upstreamChange = (
  evidence: Evidence,
  file: string,
  name: string,
  before: readonly Node[],
  after: readonly Node[],
) => {
  const { prefix } = evidence;
  const node = prefix.startsWith('node/');
  const path = file.replace(/\.d\.c?ts$/, '');
  const profile = prefix + (prefix === 'web/' ? 'globals/' : '') + path;
  const id = node ? `source:${path}#${name}` : `type:${name}`;
  const a = evidence.before[profile]?.[id],
    b = evidence.after[profile]?.[id];
  if (
    !a ||
    !b ||
    a.status === 'excluded' ||
    a.status !== b.status ||
    a.signature === b.signature ||
    !signatures(before, name, node).has(a.signature) ||
    !signatures(after, name, node).has(b.signature)
  )
    return false;
  evidence.changes.add(`${profile}#${name}`);
  return true;
};

// Keep the baseline and candidate in the same checker. TypeScript's structural
// assignability alone misses overload order, readonly and optionality changes.
export const compareDeclarations = (
  previous: string,
  current: string,
  evidence?: Evidence,
) => {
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
    const ambient =
      evidence?.prefix === 'web/' && file !== 'environment.d.ts'
        ? `web/globals/${file.replace(/\.d\.ts$/, '')}`
        : evidence?.prefix === 'workerd/' && file === 'globals.d.ts'
          ? 'workerd/globals'
          : undefined;
    if (evidence && ambient) {
      const left = evidence.before[ambient],
        right = evidence.after[ambient];
      ok(left && right, `Missing coverage for ${ambient}`);
      deepStrictEqual(
        ambientContract(before, ambient, left),
        ambientContract(after, ambient, right),
        `Facade changed: ${ambient}`,
      );
      for (const [id, item] of Object.entries(left)) {
        const current = right[id];
        if (promoted(ambient, id, left, right)) {
          added = true;
          continue;
        }
        if (!current || item.status !== current.status)
          issues.push(`${ambient}#${id}`);
        else if (item.signature !== current.signature)
          evidence.changes.add(`${ambient}#${id}`);
      }
      added ||= Object.keys(right).some((id) => !left[id]);
      continue;
    }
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
      const name = nameOf(s);
      if (
        evidence &&
        name &&
        corresponding &&
        remaining.has(corresponding) &&
        corresponding.getStart() > last &&
        corresponding.kind === s.kind &&
        nameOf(corresponding) === name &&
        upstreamChange(evidence, file, name, before, after)
      ) {
        remaining.delete(corresponding);
        last = corresponding.getStart();
        continue;
      }
      issues.push(
        `${file}:${s.getStart()} changed declaration ${s.getText().split('\n')[0]?.slice(0, 100)}`,
      );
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
      if (
        evidence &&
        isVariableStatement(statement) &&
        statement.getText().startsWith('export const ')
      ) {
        const profile = evidence.prefix + file.replace(/\.d\.c?ts$/, '');
        const declarations = statement.declarationList.declarations;
        if (
          declarations.length &&
          declarations.every((d) => {
            const name = d.name.getText();
            const item = evidence.after[profile]?.[`value:${name}`];
            return (
              !original.has(name) &&
              candidate.has(name) &&
              item?.status === 'emitted' &&
              createHash('sha256')
                .update(d.getText())
                .update('\0')
                .digest('hex') === item.signature
            );
          })
        ) {
          added = true;
          continue;
        }
      }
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
