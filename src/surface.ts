/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import ts from 'typescript';

// This adapter accepts the top-level grammar of the pinned Web libraries.
// Keep declarations intact so merged interfaces, overloads and JSDoc survive.
export function webSurface(filename: string, source: string) {
  const file = ts.createSourceFile(filename, source, ts.ScriptTarget.Latest);
  const types = new Set<string>();
  const values = new Set<string>();
  for (const statement of file.statements) {
    if (
      ts.isInterfaceDeclaration(statement) ||
      ts.isTypeAliasDeclaration(statement)
    ) {
      types.add(statement.name.text);
    } else if (ts.isVariableStatement(statement)) {
      for (const { name } of statement.declarationList.declarations) {
        if (!ts.isIdentifier(name))
          throw new Error('Unexpected binding pattern');
        values.add(name.text);
      }
    } else if (ts.isFunctionDeclaration(statement) && statement.name) {
      values.add(statement.name.text);
    } else if (
      ts.isModuleDeclaration(statement) &&
      ts.isIdentifier(statement.name)
    ) {
      values.add(statement.name.text);
      types.add(statement.name.text);
    } else {
      throw new Error(
        `Unsupported statement in ${filename} at ${statement.pos}`,
      );
    }
  }
  for (const name of ['HostBindings', 'Globals', 'globalThis', 'globals']) {
    if (types.has(name) || values.has(name))
      throw new Error(`Reserved name: ${name}`);
  }
  const globals = [...values].sort();
  const exports = [...types].sort();
  // Prefer instance members for their setters and contextual event types.
  // Limit the projection to bindings actually observed in the source.
  const scope =
    filename === 'lib.dom.d.ts' ? 'Window' : 'DedicatedWorkerGlobalScope';
  if (!types.has(scope)) throw new Error(`Missing ${scope} in ${filename}`);
  // Shadow the consumer's globalThis inside self and Document.defaultView.
  const declarations = `// Modified by hostlib from ${filename} (TypeScript ${ts.version}).
${source}
type Globals = Pick<${scope}, keyof ${scope} & keyof HostBindings>
  & Omit<HostBindings, keyof ${scope}>;
interface HostBindings {
  readonly globalThis: Globals;
${globals.map((name) => `  readonly ${name}: typeof ${name};`).join('\n')}
}
declare const globalThis: Globals;
declare const globals: Globals;
export { globals };
export type { Globals, ${exports.join(', ')} };
`;
  return { globals, types: exports, declarations };
}
