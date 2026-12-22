/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { version } from 'typescript';
import type { API } from 'typescript/sync';
import { analyze, type Entry } from './graph.ts';
import { options, validate } from './program.ts';

export const profiles = {
  window: { lib: 'dom', scope: 'Window' },
  worker: { lib: 'webworker', scope: 'DedicatedWorkerGlobalScope' },
} as const;

export const projectWeb = (api: API, name: keyof typeof profiles): Entry => {
  const { lib, scope } = profiles[name];
  const path = `web/${name}`;
  // Never bind DOM and WebWorker into the same ambient symbol table.
  const root = fileURLToPath(
    new URL(`../contracts/${path}.d.ts`, import.meta.url),
  );
  using program = api.createProgram([root], options);
  validate(program);
  const filename = `lib.${lib}.d.ts`;
  const location = program
    .getSourceFileNames()
    .find((file) => basename(file) === filename);
  const file = location && program.getSourceFile(location);
  if (!file || !program.isSourceFileDefaultLibrary(file))
    throw new Error(`Missing bundled ${filename}`);
  const source = `typescript@${version}/${filename}`;
  const surface = analyze(program.getProject().checker, [
    { file, path, source, ambient: true },
  ]).get(path)!;
  if (!surface.types.includes(scope)) throw new Error(`Missing ${scope}`);
  // Preserve overloads and documentation. Shadow globalThis so recursive
  // references in self and defaultView cannot reach the consumer's globals.
  const text = `// Adapted by hostlib from ${source}
${file.text}
interface HostBindings {
  readonly globalThis: Globals;
${surface.globals!.map((name) => `  readonly ${name}: typeof ${name};`).join('\n')}
}
type Globals = Pick<${scope}, keyof ${scope} & keyof HostBindings>
  & Omit<HostBindings, keyof ${scope}>;
declare const globalThis: Globals;
declare const globals: Globals;
export { globals };
export type { Globals, ${surface.types.join(', ')} };
`;
  surface.types.unshift('Globals');
  surface.exports.push('globals');
  return {
    path,
    original: file.text,
    text,
    surface,
    projection: { statements: file.statements.length, headerLines: 1, scope },
  };
};
