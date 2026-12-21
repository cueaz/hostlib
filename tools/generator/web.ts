/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import type { SourceFile } from 'typescript/ast';
import {
  isFunctionDeclaration,
  isIdentifier,
  isInterfaceDeclaration,
  isModuleDeclaration,
  isTypeAliasDeclaration,
  isVariableStatement,
} from 'typescript/ast/is';

export const profiles = {
  window: { lib: 'dom', scope: 'Window' },
  worker: { lib: 'webworker', scope: 'DedicatedWorkerGlobalScope' },
} as const;

type Profile = (typeof profiles)[keyof typeof profiles];

export const projectWeb = (
  file: SourceFile,
  { scope, lib }: Profile,
  version: string,
) => {
  const bindings = new Set<string>();
  const declarations = new Set<string>();

  for (const node of file.statements) {
    if (isInterfaceDeclaration(node) || isTypeAliasDeclaration(node)) {
      declarations.add(node.name.text);
    } else if (isVariableStatement(node)) {
      for (const { name } of node.declarationList.declarations) {
        if (!isIdentifier(name)) throw new Error('Unexpected binding pattern');
        bindings.add(name.text);
      }
    } else if (isFunctionDeclaration(node) && node.name) {
      bindings.add(node.name.text);
    } else if (isModuleDeclaration(node) && isIdentifier(node.name)) {
      bindings.add(node.name.text);
      declarations.add(node.name.text);
    } else {
      throw new Error(
        `Unsupported declaration in ${file.fileName} at ${node.pos}`,
      );
    }
  }
  for (const name of ['Globals', 'HostBindings', 'globals', 'globalThis']) {
    if (bindings.has(name) || declarations.has(name))
      throw new Error(`Reserved name: ${name}`);
  }
  if (!declarations.has(scope)) throw new Error(`Missing ${scope}`);

  const source = `typescript@${version}/lib.${lib}.d.ts`;
  const globals = [...bindings].sort();
  const types = [...declarations].sort();
  // Keep merged declarations together. A private globalThis binds recursive
  // references in self and defaultView to this module, even in a DOM project.
  // Instance members supply setters and contextual event overloads.
  const text = `// Adapted by hostlib from ${source}
${file.text}
interface HostBindings {
  readonly globalThis: Globals;
${globals.map((name) => `  readonly ${name}: typeof ${name};`).join('\n')}
}
type Globals = Pick<${scope}, keyof ${scope} & keyof HostBindings>
  & Omit<HostBindings, keyof ${scope}>;
declare const globalThis: Globals;
declare const globals: Globals;
export { globals };
export type { Globals, ${types.join(', ')} };
`;
  return {
    text,
    surface: {
      source,
      globals,
      types: ['Globals', ...types],
      exports: ['globals'],
    },
  };
};
