/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Identifier, Node } from 'typescript/ast';
import { isIdentifier } from 'typescript/ast/is';
import {
  type API,
  type Symbol as HostSymbol,
  SymbolFlags,
} from 'typescript/sync';
import { environment } from './ecmascript.ts';
import type { Entry, Surface } from './graph.ts';
import { record as decision } from './inventory.ts';
import { auditNodeFiles } from './node-audit.ts';
import { bindingShape, nodeBindings, resolveSymbol } from './node-bindings.ts';
import {
  collectNode,
  current,
  local,
  nodeSource,
  renderNode,
  scope,
} from './node-source.ts';
import { options, validate } from './program.ts';

// The CommonJS loader supplies these as function parameters. They are not
// properties of globalThis in an ES module.
const commonJS = new Set([
  'exports',
  'require',
  'module',
  '__filename',
  '__dirname',
]);

const newSurface = (source: string): Surface => ({
  source,
  types: [],
  exports: [],
  aliases: Object.create(null),
  globalTargets: Object.create(null),
  declarations: Object.create(null),
  origins: Object.create(null),
});

export const projectNode = (api: API, source = current): Entry[] => {
  const { node, undici, nodeHeader } = source;
  using program = api.createProgram([node.index], {
    ...options,
    typeRoots: [join(node.root, '..')],
  });
  validate(program);
  const checker = program.getProject().checker;
  const input = collectNode(program, source);
  const modules = new Map<string, readonly HostSymbol[]>();
  const bare: string[] = [];
  for (const symbol of checker.getAmbientModules()) {
    const name = JSON.parse(symbol.name) as string;
    if (name.startsWith('node:'))
      modules.set(
        name.slice(5),
        nodeBindings(checker, symbol, input.units.get(name.slice(5))!),
      );
    else bare.push(name);
  }
  for (const name of bare)
    if (!modules.has(name)) throw new Error(`Missing node: alias for ${name}`);
  const support = new Map<string, string>();
  for (const key of input.units.keys()) {
    if (modules.has(key)) continue;
    if (!key.startsWith('_internal/'))
      throw new Error(`Unindexed module: ${key}`);
    support.set(
      `${key}.d.cts`,
      renderNode(input, key, key === scope ? input.globals : new Set()),
    );
  }
  support.set(
    'LICENSES/undici.txt',
    readFileSync(join(undici.root, 'LICENSE'), 'utf8'),
  );
  const license = readFileSync(node.index, 'utf8').match(
    /^\/\*\*[\s\S]*?\*\//,
  )?.[0];
  if (!license) throw new Error('Missing Node documentation license');
  support.set('LICENSES/node-docs.txt', `${license}\n`);

  const entries: Entry[] = [];
  const ids = new Map<number, string>();
  const publicNodes = new Map<Surface, Map<string, Node[]>>();
  const roots: { symbol: HostSymbol; surface: Surface; name: string }[] = [];
  const resolve = (symbol: HostSymbol) => resolveSymbol(checker, symbol);
  const record = (surface: Surface, key: string, binding: HostSymbol) => {
    const symbol = resolve(binding);
    const name = binding.name;
    const nodes = publicNodes.get(surface) ?? new Map<string, Node[]>();
    nodes.set(
      name,
      symbol.declarations.map((d) => d.resolve()!),
    );
    publicNodes.set(surface, nodes);
    const id = `node/${key}#${name}`;
    const alias = ids.get(symbol.id);
    if (alias) surface.aliases[name] = alias;
    else {
      ids.set(symbol.id, id);
      roots.push({ symbol, surface, name });
    }
    if (symbol.flags & (SymbolFlags.Type | SymbolFlags.Namespace))
      surface.types.push(name);
    if (symbol.flags & SymbolFlags.Value) surface.exports.push(name);
  };
  for (const key of [...modules.keys()].sort()) {
    const bindings = modules.get(key)!;
    const surface = newSurface(node.source);
    for (const symbol of bindings) record(surface, key, symbol);
    surface.exports.sort();
    surface.types.sort();
    const text = renderNode(input, key, new Set(bindings.map((s) => s.name)));
    entries.push({
      path: `node/${key}`,
      native: `node:${key}`,
      bindingShape: bindingShape(checker, bindings),
      surface,
      text,
      original: text,
    });
  }

  const globals = newSurface(node.source);
  for (const name of [...input.globals].sort()) {
    if (name.startsWith('_') && !commonJS.has(name)) continue;
    const symbol = checker.resolveName(
      name,
      SymbolFlags.Type | SymbolFlags.Namespace | SymbolFlags.Value,
    );
    if (!symbol) throw new Error(`Missing global ${name}`);
    record(globals, 'globals', symbol);
  }
  globals.globals = globals.exports.filter((name) => !commonJS.has(name));
  for (const name of globals.globals) {
    const alias = globals.aliases[name];
    if (alias) globals.globalTargets[name] = alias;
  }
  const loader = globals.exports.filter((name) => commonJS.has(name));
  globals.exports = ['globals'];
  support.set('_internal/environment.d.cts', environment(api));

  const exports = globals.types.map((name) => `  ${name},`).join('\n');
  const facade = `${nodeHeader}

import type * as Scope from './_internal/scope.cjs';

export type {
${exports}
} from './_internal/scope.cjs';

export type CommonJS = Pick<
  typeof Scope,
  ${loader.map((name) => JSON.stringify(name)).join(' | ')}
>;

export type Globals = Omit<typeof Scope, keyof CommonJS | "global" | "default"> & {
  readonly globalThis: Globals;
  readonly global: Globals;
} & import('./_internal/environment.cjs').ECMAScriptGlobals;

export declare const globals: Globals;
`;
  globals.types.push('CommonJS', 'Globals');
  globals.types.sort();
  entries.push({
    path: 'node/globals',
    surface: globals,
    text: facade,
    original: facade,
    support,
  });
  // Index original symbols before disposing the compiler snapshot. Collect
  // every merged declaration and overload, never serialized compiler IDs.
  const refs: Identifier[] = [];
  const owners: Set<string>[] = [];
  const flush = () => {
    if (!refs.length) return;
    checker.getSymbolAtLocation(refs).forEach((symbol, i) => {
      const id = symbol && ids.get(resolve(symbol).id);
      if (id) owners[i]!.add(id);
    });
    refs.length = owners.length = 0;
  };
  const pending: { edges: Set<string>; dependencies: string[]; id: string }[] =
    [];
  for (const { symbol, surface, name } of roots) {
    const edges = new Set<string>();
    const dependencies: string[] = [];
    const lines: number[] = [];
    const origins: string[] = [];
    surface.declarations[name] = { lines, dependencies };
    surface.origins![name] = origins;
    pending.push({ edges, dependencies, id: ids.get(symbol.id)! });
    const visit = (n: Node): void => {
      if (isIdentifier(n)) {
        refs.push(n);
        owners.push(edges);
        if (refs.length === 2048) flush();
      }
      n.forEachChild(visit);
    };
    for (const handle of symbol.declarations) {
      const declaration = handle.resolve();
      if (!declaration) throw new Error(`Missing declaration for ${name}`);
      const file = declaration.getSourceFile();
      if (program.isSourceFileDefaultLibrary(file)) continue;
      const line =
        file.getLineAndCharacterOfPosition(declaration.getStart()).line + 1;
      lines.push(line);
      origins.push(`${local(node.root, file.fileName)}:${line}`);
      visit(declaration);
    }
  }
  flush();
  for (const { edges, dependencies, id } of pending) {
    edges.delete(id);
    dependencies.push(...[...edges].sort());
  }
  for (const entry of entries) {
    entry.inventory = {};
    const { surface } = entry;
    for (const [space, names] of Object.entries({
      type: surface.types,
      value: surface.exports,
      global: surface.globals ?? [],
    })) {
      for (const name of names) {
        const target = surface.aliases[name] ?? surface.globalTargets[name];
        const reason =
          target ?? (commonJS.has(name) ? 'CommonJS wrapper' : undefined);
        decision(
          entry.inventory,
          `${space}:${name}`,
          target ? 'aliased' : 'transformed',
          publicNodes.get(surface)?.get(name) ?? [],
          reason,
        );
      }
    }
  }
  auditNodeFiles(api, program, entries, node.root, undici.root);
  return entries;
};

export const maintenance: Record<string, string> = JSON.parse(
  readFileSync(
    new URL('../../packages/node/versions.json', import.meta.url),
    'utf8',
  ),
);

export const lines = Object.keys(maintenance).map(Number);
for (const line of lines)
  if (!Number.isSafeInteger(line) || !maintenance[line]?.startsWith(`${line}.`))
    throw new Error(`Invalid Node maintenance line ${line}`);

export const lineSource = (line: number) => {
  const source = nodeSource(`node${line}`);
  if (!source.node.version.startsWith(`${line}.`))
    throw new Error(`Unexpected Node major ${source.node.version}`);
  return source;
};

export const projectNodeLines = (api: API) => {
  const entries = projectNode(api);
  for (const line of lines) {
    const source = lineSource(line);
    const qualify = (path: string) => path.replace(/^node\//, `node/v${line}/`);
    for (const entry of projectNode(api, source)) {
      entry.path = qualify(entry.path);
      const { surface } = entry;
      for (const mapping of [surface.aliases, surface.globalTargets])
        for (const [name, path] of Object.entries(mapping))
          mapping[name] = qualify(path);
      for (const record of Object.values(surface.declarations))
        record.dependencies = record.dependencies.map(qualify);
      for (const item of Object.values(entry.inventory!))
        if (item.reason) item.reason = qualify(item.reason);
      entry.support?.set(
        'LICENSES/node.txt',
        readFileSync(join(source.node.root, 'LICENSE'), 'utf8'),
      );
      entries.push(entry);
    }
  }
  return entries;
};
