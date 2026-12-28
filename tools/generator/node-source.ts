/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, posix, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Node, Statement } from 'typescript/ast';
import {
  isClassDeclaration,
  isEnumDeclaration,
  isExportAssignment,
  isExportDeclaration,
  isExternalModuleReference,
  isFunctionDeclaration,
  isIdentifier,
  isImportDeclaration,
  isImportEqualsDeclaration,
  isImportTypeNode,
  isInterfaceDeclaration,
  isLiteralTypeNode,
  isModuleBlock,
  isModuleDeclaration,
  isNamedExports,
  isNamedImports,
  isStringLiteral,
  isTypeAliasDeclaration,
  isVariableStatement,
} from 'typescript/ast/is';
import { isExternalModule } from 'typescript/ast/utils';
import type { Program } from 'typescript/sync';
import { attribution } from './notices.ts';

const metadata = (path: string) => {
  const { name, version, types } = JSON.parse(readFileSync(path, 'utf8'));
  return {
    version: version as string,
    root: dirname(path),
    source: `${name}@${version}`,
    index: join(dirname(path), types),
  };
};

const mitHeader = (input: ReturnType<typeof metadata>, notice: string) => {
  const text = readFileSync(join(input.root, 'LICENSE'), 'utf8');
  const copyrights = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => /^Copyright\b/i.test(line));
  if (!copyrights.length || !text.includes('Permission is hereby granted'))
    throw new Error(`Review the license for ${input.source}`);
  return attribution(input.source, notice, copyrights, 'MIT');
};

export const nodeSource = (
  name: string,
  pkg = fileURLToPath(import.meta.resolve(`${name}/package.json`)),
) => {
  const node = metadata(pkg);
  const undici = metadata(
    createRequire(pkg).resolve('undici-types/package.json'),
  );
  return {
    node,
    undici,
    nodeHeader: mitHeader(
      node,
      'dist/LICENSES/node.txt and dist/LICENSES/node-docs.txt',
    ),
    undiciHeader: mitHeader(undici, 'dist/LICENSES/undici.txt'),
  };
};

export const current = nodeSource('@types/node');
export const { node, undici } = current;
export const scope = '_internal/scope';

export const local = (base: string, file: string) =>
  relative(base, file).replaceAll('\\', '/');

const specifier = (key: string, target: string) => {
  const path = posix.relative(posix.dirname(key), `${target}.cjs`);
  return path.startsWith('.') ? path : `./${path}`;
};

const bindings = (n: Statement): string[] => {
  if (isVariableStatement(n))
    return n.declarationList.declarations.map((d) => d.name.getText());
  if (isImportDeclaration(n)) {
    const clause = n.importClause;
    const imports = clause?.namedBindings;
    return [
      ...(clause?.name ? [clause.name.text] : []),
      ...(imports
        ? isNamedImports(imports)
          ? imports.elements.map((e) => e.name.text)
          : [imports.name.text]
        : []),
    ];
  }
  if (
    isClassDeclaration(n) ||
    isEnumDeclaration(n) ||
    isFunctionDeclaration(n) ||
    isModuleDeclaration(n) ||
    isInterfaceDeclaration(n) ||
    isTypeAliasDeclaration(n) ||
    isImportEqualsDeclaration(n)
  )
    return n.name ? [n.name.text] : [];
  return [];
};

const globalBlock = (n: Statement) =>
  isModuleDeclaration(n) &&
  isIdentifier(n.name) &&
  n.name.text === 'global' &&
  n.body &&
  isModuleBlock(n.body)
    ? n.body
    : undefined;

// Older declaration lines implement bare modules and forward node: names.
// Determine the direction per module, including mixed-version inputs.
export const forwarders = (program: Program) => {
  const aliases = new Set<string>();
  const bodies = new Map<string, string>();
  for (const sym of program.getProject().checker.getAmbientModules()) {
    const name = JSON.parse(sym.name) as string;
    const other = name.startsWith('node:') ? name.slice(5) : `node:${name}`;
    // Restrict alias detection to forwarding statements. Only the
    // module specifier may differ in equivalent export assignments.
    const normalized: string[] = [];
    let forwarded = false;
    const pure = sym.declarations.every((d) => {
      const n = d.resolve();
      if (!n || !isModuleDeclaration(n) || !n.body || !isModuleBlock(n.body))
        return false;
      return n.body.statements.every((m) => {
        if (isExportAssignment(m)) {
          normalized.push(m.getText());
          return true;
        }
        const ref = isExportDeclaration(m)
          ? m.moduleSpecifier
          : isImportEqualsDeclaration(m) &&
              isExternalModuleReference(m.moduleReference)
            ? m.moduleReference.expression
            : undefined;
        if (!ref || !isStringLiteral(ref)) return false;
        if (ref.text === other) forwarded = true;
        const start = ref.getStart() - m.getStart();
        normalized.push(
          m.getText().slice(0, start) +
            JSON.stringify(ref.text.replace(/^node:/, '')) +
            m.getText().slice(ref.end - m.getStart()),
        );
        return true;
      });
    });
    if (!pure || !normalized.length) continue;
    if (forwarded) aliases.add(name);
    else bodies.set(name, JSON.stringify(normalized));
  }
  for (const [name, body] of bodies)
    if (bodies.get(`node:${name}`) === body) aliases.add(name);
  return aliases;
};

// A variable can be declared in both a script and a global augmentation.
// Preserve the augmentation so its lexical dependencies remain in scope.
export const repeatedGlobal = (program: Program, s: Statement) => {
  if (!isVariableStatement(s) || s.declarationList.declarations.length !== 1)
    return false;
  const declaration = s.declarationList.declarations[0]!;
  return program
    .getProject()
    .checker.getSymbolAtLocation([declaration.name])[0]
    ?.declarations.some((d) => {
      const other = d.resolve();
      return (
        other &&
        other.getSourceFile() !== s.getSourceFile() &&
        other.parent?.parent?.parent &&
        isModuleBlock(other.parent.parent.parent) &&
        other.getText() === declaration.getText()
      );
    });
};

export const polyfill = (path: string, s: Statement) =>
  path.startsWith('compatibility/') && isInterfaceDeclaration(s);

export const collectNode = (program: Program, source: typeof current) => {
  const { node, undici } = source;
  const aliases = forwarders(program);
  const units = new Map<string, Statement[]>();
  const globals = new Set<string>();
  const add = (key: string, statements: readonly Statement[]) => {
    const list = units.get(key) ?? [];
    for (const statement of statements) {
      list.push(statement);
      const declarations =
        key === scope ? [statement] : globalBlock(statement)?.statements;
      for (const declaration of declarations ?? [])
        for (const name of bindings(declaration)) globals.add(name);
    }
    units.set(key, list);
  };
  for (const file of program.getSourceFileNames()) {
    const source = program.getSourceFile(file)!;
    if (program.isSourceFileDefaultLibrary(source)) continue;
    const path = local(node.root, file).replace(/\.d\.ts$/, '');
    if (!local(undici.root, file).startsWith('../')) {
      add(
        `_internal/undici/${local(undici.root, file).replace(/\.d\.ts$/, '')}`,
        source.statements,
      );
      continue;
    }
    if (path.startsWith('../'))
      throw new Error(`Unmapped Node dependency: ${file}`);
    for (const statement of source.statements) {
      if (
        polyfill(path, statement) ||
        (!isExternalModule(source) && repeatedGlobal(program, statement))
      )
        continue;
      if (isModuleDeclaration(statement) && isStringLiteral(statement.name)) {
        const original = statement.name.text;
        if (aliases.has(original)) continue;
        const id = original.startsWith('node:') ? original : `node:${original}`;
        if (
          !/^node:[a-z0-9_-]+(?:\/[a-z0-9_-]+)*$/i.test(id) ||
          id === 'node:globals' ||
          id.startsWith('node:_internal/')
        )
          throw new Error(`Unsafe or reserved module path: ${id}`);
        if (!statement.body || !isModuleBlock(statement.body))
          throw new Error(`Missing module body: ${id}`);
        add(id.slice(5), statement.body.statements);
      } else
        add(!isExternalModule(source) ? scope : `_internal/${path}`, [
          statement,
        ]);
    }
  }
  return { units, globals, ...source };
};

type Context = ReturnType<typeof collectNode>;

const moduleString = (n: Node) => {
  const parent = n.parent;
  return (
    parent &&
    (isImportDeclaration(parent) ||
      isExportDeclaration(parent) ||
      isExternalModuleReference(parent) ||
      (isLiteralTypeNode(parent) &&
        parent.parent &&
        isImportTypeNode(parent.parent)))
  );
};

// Rewrite only module specifiers. Identical strings in overloads, property
// names, comments and process.getBuiltinModule's lookup table stay intact.
export const renderNode = (
  { units, globals, nodeHeader, undiciHeader }: Context,
  key: string,
  exported: Set<string>,
) => {
  const statements = units.get(key)!;
  const locals = new Set(statements.flatMap(bindings));
  const assigned = statements.some(isExportAssignment);
  const named = new Set<string>();
  for (const n of statements)
    if (
      isExportDeclaration(n) &&
      !n.moduleSpecifier &&
      n.exportClause &&
      isNamedExports(n.exportClause)
    )
      for (const e of n.exportClause.elements) named.add(e.name.text);
  const refs = new Set<string>();
  const lines: string[] = [];
  const target = specifier(key, scope);
  for (const statement of statements) {
    const edits: { start: number; end: number; value: string }[] = [];
    const visit = (n: Node): void => {
      if (isIdentifier(n)) refs.add(n.text);
      if (isStringLiteral(n) && moduleString(n)) {
        const name = n.text;
        const dest =
          name === 'undici-types'
            ? '_internal/undici/index'
            : name.startsWith('.')
              ? posix.join(posix.dirname(key), name.replace(/\.js$/, ''))
              : name.replace(/^node:/, '');
        if (!units.has(dest))
          throw new Error(`Unmapped dependency ${key} -> ${name}`);
        edits.push({
          start: n.getStart(),
          end: n.end,
          value: JSON.stringify(specifier(key, dest)),
        });
      }
      n.forEachChild(visit);
    };
    visit(statement);
    const start = statement.getStart();
    let text = statement.getText();
    for (const edit of edits.reverse())
      text =
        text.slice(0, edit.start - start) +
        edit.value +
        text.slice(edit.end - start);
    if (globalBlock(statement)) {
      text = text.replace(
        /^(declare\s+)?global\b/,
        `declare module "${target}"`,
      );
    } else {
      if (
        (isClassDeclaration(statement) ||
          isFunctionDeclaration(statement) ||
          isVariableStatement(statement) ||
          isModuleDeclaration(statement) ||
          isEnumDeclaration(statement)) &&
        !/^(export|declare)\b/.test(text)
      )
        text = `declare ${text}`;
      if (
        !assigned &&
        !isImportDeclaration(statement) &&
        !isImportEqualsDeclaration(statement) &&
        !text.startsWith('export ') &&
        bindings(statement).some(
          (name) => exported.has(name) && !named.has(name),
        )
      )
        text = `export ${text}`;
    }
    const doc = statement
      .getFullText()
      .slice(0, start - statement.getFullStart())
      .trim();
    if (doc.startsWith('/**')) lines.push(doc);
    else if (key.startsWith('_internal/undici/'))
      for (const line of doc.split('\n'))
        if (/^\/\/(?!\/).*\b(MIT|copyright|license)\b/i.test(line))
          lines.push(line);
    lines.push(text);
  }
  const prelude: string[] = [];
  if (key === scope) {
    for (const [id, group] of units)
      if (group.some(globalBlock))
        prelude.push(`import "${specifier(key, id)}";`);
    // Resolve the intrinsic Error independently of any nested Node namespace.
    prelude.push(
      'export type Error = globalThis.Error;',
      'declare const globalThis: typeof import("./scope.cjs") & { readonly globalThis: typeof globalThis };',
    );
  } else {
    if (refs.has('globalThis'))
      prelude.push(`import * as globalThis from "${target}";`);
    const imports = [...globals]
      .filter((name) => refs.has(name) && !locals.has(name))
      .sort();
    if (imports.length)
      prelude.push(`import { ${imports.join(', ')} } from "${target}";`);
  }
  const header = key.startsWith('_internal/undici/')
    ? undiciHeader
    : nodeHeader;
  return [header, ...prelude, ...lines, ''].join('\n');
};
