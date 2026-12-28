/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { type ParseResult, type ParserPlugin, parse } from '@babel/parser';

type Statement = ParseResult['program']['body'][number];
type Import = Extract<Statement, { type: 'ImportDeclaration' }>;

const profile =
  /^@hostlib\/(?:web\/globals\/[a-z][a-z0-9-]*|(?:node|workerd)\/globals)$/;

const statements = (code: string, id: string): Statement[] => {
  const plugins: ParserPlugin[] = [];
  if (/\.[cm]?tsx?$/.test(id)) plugins.push('typescript');
  if (id.endsWith('x')) plugins.push('jsx');

  try {
    return parse(code, { sourceType: 'module', plugins }).program.body;
  } catch (error) {
    // Let the next loader handle syntax extensions. Surface parser defects.
    if (error instanceof SyntaxError) return [];
    throw error;
  }
};

const importsGlobals = ({ specifiers }: Import) => {
  let found = false;

  for (const binding of specifiers) {
    if (binding.type !== 'ImportSpecifier') return false;
    if (binding.importKind === 'type') continue;

    const { imported } = binding;
    if (imported.type !== 'Identifier' || imported.name !== 'globals') {
      return false;
    }
    found = true;
  }

  return found;
};

export const profileImports = (code: string, id: string) => {
  const imports = [];

  for (const node of statements(code, id)) {
    if (node.type !== 'ImportDeclaration') continue;
    if (node.importKind === 'type' || node.attributes?.length || node.phase)
      continue;

    const { value: specifier, start, end } = node.source;
    if (!profile.test(specifier)) continue;

    const range =
      start != null && end != null && importsGlobals(node)
        ? { start, end }
        : undefined;

    imports.push({ specifier, range });
  }

  return imports;
};
