/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { fileURLToPath } from 'node:url';
import { type API, SymbolFlags } from 'typescript/sync';
import pkg from '../../packages/node/package.json' with { type: 'json' };

// Reflect the public entry points so the CLI cannot drift from the Node package.
export const indexNode = (api: API) => {
  const entries = Object.entries(pkg.exports).map(([path, entry]) => ({
    path: path.replace('./', 'node/'),
    file: fileURLToPath(
      new URL(`../../packages/node/${entry.types}`, import.meta.url),
    ),
  }));
  using program = api.createProgram(
    entries.map(({ file }) => file),
    { types: [], lib: ['es2024'] },
  );
  const checker = program.getProject().checker;
  return Object.fromEntries(
    entries.map(({ path, file }) => {
      const module = checker.getSymbolOfSourceFile(file);
      if (!module) throw new Error(`Missing module: ${path}`);
      const symbols = checker.getExportsOfModule(module);
      const scope = symbols.find((symbol) => symbol.name === 'Globals');
      const globals =
        scope &&
        checker
          .getDeclaredTypeOfSymbol(scope)
          .getProperties()
          .map((property) => property.name)
          .filter((name) => name !== 'globalThis')
          .sort();
      const names = (flags: SymbolFlags) =>
        symbols
          .filter((symbol) => symbol.flags & flags)
          .map((symbol) => symbol.name)
          .sort();
      return [
        path,
        {
          source: 'hostlib Node subset',
          globals,
          exports: names(SymbolFlags.Value),
          // The only aliases in the curated declarations are explicit type re-exports.
          types: names(SymbolFlags.Type | SymbolFlags.Alias),
        },
      ];
    }),
  );
};
