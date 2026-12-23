/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import type { API } from 'typescript/sync';
import { analyze, type Entry } from './graph.ts';
import { auditGlobals } from './inventory.ts';
import { attribution, banner } from './notices.ts';
import { options, validate } from './program.ts';

export const projectAmbient = (
  api: API,
  root: string,
  path: string,
  source: string,
  scope: string,
  notice: string,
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
  const header = attribution(source, notice, [], 'Apache-2.0');
  // Preserve original line numbers without changing the consumer's lib set.
  const original = file.text.replace(
    /^[ \t]*\/\/\/[ \t]*<reference\s+lib=[^>]+\/>[ \t]*$/gm,
    '',
  );
  const text = `${header}
${original}
interface HostBindings {
  readonly globalThis: Globals;
${surface.globals!.map((name) => `  readonly ${name}: typeof ${name};`).join('\n')}
}
type Globals = Pick<${scope}, keyof ${scope} & keyof HostBindings>
  & Omit<HostBindings, keyof ${scope}>;
type GlobalThis = Globals & import('./environment.js').Environment;
declare const globalThis: Globals;
declare const globals: Globals;
export { globals };
export type { GlobalThis, Globals, ${surface.types.join(', ')} };
`;
  surface.types.unshift('GlobalThis', 'Globals');
  surface.exports.push('globals');
  const entry: Entry = {
    path,
    original,
    text,
    surface,
    support: new Map([
      [
        'environment.d.ts',
        `${banner()}\nexport type Environment = typeof globalThis;\n`,
      ],
    ]),
    projection: {
      statements: file.statements.length,
      headerLines: header.split('\n').length,
      scope,
    },
  };
  auditGlobals(file, entry, available);
  return entry;
};
