/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import type { Statement } from 'typescript/ast';
import {
  isExportAssignment,
  isModuleDeclaration,
  isSourceFile,
  isStringLiteral,
} from 'typescript/ast/is';
import {
  type Checker,
  type Symbol as HostSymbol,
  SymbolFlags,
} from 'typescript/sync';

export const resolveSymbol = (checker: Checker, symbol: HostSymbol) =>
  symbol.flags & SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol;

// A CommonJS export assignment may expose an object whose properties are
// absent from the namespace symbol (process, console and constants).
export const nodeBindings = (
  checker: Checker,
  module: HostSymbol,
  statements: readonly Statement[],
) => {
  const bindings = new Map(
    checker.getExportsOfModule(module).map((s) => [s.name, s]),
  );
  const assignment = statements.find(isExportAssignment);
  if (assignment) {
    const symbol = checker.getSymbolAtLocation(assignment.expression);
    if (!symbol)
      throw new Error(`Unresolved export assignment in ${module.name}`);
    const target = resolveSymbol(checker, symbol);
    if (target.flags & SymbolFlags.Variable) {
      for (const member of checker.getTypeOfSymbol(target).getProperties()) {
        if (!member.name.startsWith('__@') && !bindings.has(member.name))
          bindings.set(member.name, member);
      }
    }
  }
  return [...bindings.values()];
};

// Compare type/value/namespace spaces and overload multiplicity. Symbol IDs
// cannot be compared across the upstream and consumer compiler projects.
export const bindingShape = (
  checker: Checker,
  bindings: readonly HostSymbol[],
) =>
  bindings
    .map((binding) => {
      const symbol = resolveSymbol(checker, binding);
      const spaces = [
        symbol.flags & SymbolFlags.Type ? 'type' : '',
        symbol.flags & SymbolFlags.Value ? 'value' : '',
        symbol.flags & SymbolFlags.Namespace ? 'namespace' : '',
      ];
      const kinds = symbol.declarations
        .map((handle) => handle.resolve()!)
        .filter(
          (n) =>
            !isSourceFile(n) &&
            !(isModuleDeclaration(n) && isStringLiteral(n.name)),
        )
        .map((n) => n.kind)
        .sort((a, b) => a - b);
      return [binding.name, ...spaces, ...kinds].join('/');
    })
    .sort();
