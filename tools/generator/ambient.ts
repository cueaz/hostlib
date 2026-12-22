/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import type { API } from 'typescript/sync';
import { analyze, type Entry } from './graph.ts';
import { options, validate } from './program.ts';

export const projectAmbient = (
  api: API,
  root: string,
  path: string,
  source: string,
  scope: string,
  available?: Set<string>,
): Entry => {
  using program = api.createProgram([root], options);
  validate(program);
  const file = program.getSourceFile(root);
  if (!file) throw new Error(`Missing declarations: ${source}`);
  const surface = analyze(program.getProject().checker, [
    { file, path, source, ambient: true },
  ]).get(path)!;
  if (available)
    surface.globals = surface.globals!.filter((name) => available.has(name));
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
