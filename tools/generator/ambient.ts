/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import type { API } from 'typescript/sync';
import { environment } from './ecmascript.ts';
import { analyze, type Entry } from './graph.ts';
import { auditGlobals } from './inventory.ts';
import { attribution } from './notices.ts';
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
  if (available) {
    surface.globals = surface.globals!.filter((name) => available.has(name));
  }

  if (!surface.types.includes(scope)) throw new Error(`Missing ${scope}`);

  const header = attribution(source, notice, [], 'Apache-2.0');
  // Preserve original line numbers without changing the consumer's lib set.
  const original = file.text.replace(
    /^[ \t]*\/\/\/[ \t]*<reference\s+lib=[^>]+\/>[ \t]*$/gm,
    '',
  );

  // Keep upstream declarations intact. Only the appended facade belongs to us.
  // Its local globalThis keeps self and defaultView inside the selected profile.
  const bindings = surface.globals!.map(
    (name) => `  readonly ${name}: typeof ${name};`,
  );
  const exports = ['Globals', ...surface.types].map((name) => `  ${name},`);
  const text = `${header}
${original}
interface HostBindings {
  readonly globalThis: Globals;
${bindings.join('\n')}
}

type Globals = Pick<${scope}, keyof ${scope} & keyof HostBindings>
  & Omit<HostBindings, keyof ${scope}>
  & import('./environment.js').ECMAScriptGlobals;

declare const globalThis: Globals;
declare const globals: Globals;

export { globals };
export type {
${exports.join('\n')}
};
`;

  surface.types.unshift('Globals');
  surface.exports.push('globals');

  const entry: Entry = {
    path,
    original,
    text,
    surface,
    support: new Map([['environment.d.ts', environment(api)]]),
    projection: {
      statements: file.statements.length,
      headerLines: header.split('\n').length,
      scope,
    },
  };
  auditGlobals(file, entry, available);
  return entry;
};
