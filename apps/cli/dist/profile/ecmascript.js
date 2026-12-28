/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */
import { mkdtempDisposableSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SymbolFlags } from 'typescript/sync';
import { banner } from './notices.js';
import { options, validate } from './program.js';
const cache = new WeakMap();
// Discover values in a clean compiler realm. The consumer supplies the actual
// constructor types and filters out names absent from its selected libraries.
export const environment = (api) => {
    const cached = cache.get(api);
    if (cached)
        return cached;
    using dir = mkdtempDisposableSync(join(tmpdir(), 'hostlib-es-'));
    const file = join(dir.path, 'probe.mts');
    writeFileSync(file, 'export {};');
    using program = api.createProgram([file], { ...options, lib: ['esnext'] });
    validate(program);
    const checker = program.getProject().checker;
    const global = checker
        .getSymbolsInScope(program.getSourceFile(file), SymbolFlags.Value)
        .find((s) => s.name === 'globalThis');
    if (!global)
        throw new Error('Missing ECMAScript global object');
    const names = checker
        .getTypeOfSymbol(global)
        .getProperties()
        .map((s) => s.name)
        .filter((name) => name !== 'globalThis')
        .sort();
    if (!names.length)
        throw new Error('Empty ECMAScript global object');
    const text = `${banner()}

type Names =
${names.map((name) => `  | ${JSON.stringify(name)}`).join('\n')};

export type ECMAScriptGlobals = Pick<
  typeof globalThis,
  Extract<Names, keyof typeof globalThis>
>;
`;
    cache.set(api, text);
    return text;
};
