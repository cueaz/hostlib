/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { isAbsolute, relative } from 'node:path';
import MagicString from 'magic-string';
import { createUnplugin } from 'unplugin';
import type { Decision, Options } from '../types/options.js';
import { profileImports } from './imports.ts';

const virtual = /^virtual-hostlib-[a-f0-9]{32}\.js$/;
const runtime = `/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */
export const globals = globalThis;
`;

const eligible = (id: string) =>
  isAbsolute(id) &&
  !/[?#\0]/.test(id) &&
  !/(?:^|[/\\])node_modules[/\\]/.test(id) &&
  /\.[cm]?[jt]sx?$/.test(id);

const matchesRuntime = (id: string, source: string) => {
  try {
    const path = createRequire(id).resolve(source);
    return readFileSync(path, 'utf8').replaceAll('\r\n', '\n') === runtime;
  } catch {
    return false;
  }
};

// Keep the imported binding in a leaf module. Moving it into the importer
// changes initialization order in cycles and can capture a local globalThis.
const virtualId = (id: string, specifier: string) => {
  const hash = createHash('sha256')
    .update(relative(process.cwd(), id))
    .update('\0')
    .update(specifier)
    .digest('hex');

  return `virtual-hostlib-${hash.slice(0, 32)}.js`;
};

const decision = (
  options: Options,
  id: string,
  specifier: string,
): Decision => {
  if (options.include?.(id, specifier) === false) return 'excluded';
  if (!matchesRuntime(id, specifier)) return 'runtime';
  return options.dryRun ? 'eligible' : 'rewritten';
};

const transform = (options: Options, code: string, id: string) => {
  if (!eligible(id) || !code.includes('@hostlib/')) return null;

  let output: MagicString | undefined;
  for (const { specifier, range } of profileImports(code, id)) {
    const reason = range ? decision(options, id, specifier) : 'unsupported';
    options.onDecision?.({ id, specifier, reason });
    if (!range || reason !== 'rewritten') continue;

    output ??= new MagicString(code);
    output.overwrite(
      range.start,
      range.end,
      JSON.stringify(virtualId(id, specifier)),
    );
  }

  if (!output) return null;
  return {
    code: output.toString(),
    map: output.generateMap({ hires: true, source: id, includeContent: true }),
  };
};

export const hostlib = createUnplugin<Options | undefined, false>(
  (options = {}) => ({
    name: '@hostlib/unplugin',
    enforce: 'pre',
    vite: { apply: 'build' },

    resolveId: (id) => (virtual.test(id) ? id : null),
    loadInclude: (id) => virtual.test(id),
    load: (id) => (virtual.test(id) ? runtime : null),

    transformInclude: eligible,
    transform: (code, id) => transform(options, code, id),
  }),
);
