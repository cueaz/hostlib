/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { isAbsolute, relative } from 'node:path';
import { parse } from '@babel/parser';
import MagicString from 'magic-string';
import { createUnplugin } from 'unplugin';

import type { Options } from '../types/options.js';

const profile =
  /^@hostlib\/(?:web\/globals\/[a-z][a-z0-9-]*|(?:node|workerd)\/globals)$/;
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
export const hostlib = createUnplugin<Options | undefined, false>(
  (options) => ({
    name: '@hostlib/unplugin',
    enforce: 'pre',
    vite: { apply: 'build' },
    resolveId(id) {
      return virtual.test(id) ? id : null;
    },
    loadInclude(id) {
      return virtual.test(id);
    },
    load(id) {
      return virtual.test(id) ? runtime : null;
    },
    transformInclude: eligible,
    transform(code, id) {
      if (!eligible(id) || !code.includes('@hostlib/')) return null;
      let body: ReturnType<typeof parse>['program']['body'];
      try {
        const plugins: ('typescript' | 'jsx')[] = [];
        if (/\.[cm]?tsx?$/.test(id)) plugins.push('typescript');
        if (id.endsWith('x')) plugins.push('jsx');
        body = parse(code, { sourceType: 'module', plugins }).program.body;
      } catch {
        // A later loader may understand additional syntax.
        return null;
      }
      let output: MagicString | undefined;
      for (const node of body) {
        if (
          node.type !== 'ImportDeclaration' ||
          node.importKind === 'type' ||
          node.attributes?.length ||
          node.phase
        )
          continue;
        const { source, specifiers } = node;
        if (!profile.test(source.value)) continue;
        const report = (
          reason: Parameters<NonNullable<Options['onDecision']>>[0]['reason'],
        ) => options?.onDecision?.({ id, specifier: source.value, reason });
        if (
          source.start == null ||
          source.end == null ||
          !specifiers.some(
            (s) => s.type === 'ImportSpecifier' && s.importKind !== 'type',
          ) ||
          !specifiers.every(
            (s) =>
              s.type === 'ImportSpecifier' &&
              (s.importKind === 'type' ||
                (s.imported.type === 'Identifier' &&
                  s.imported.name === 'globals')),
          )
        ) {
          report('unsupported');
          continue;
        }
        if (options?.include?.(id, source.value) === false) {
          report('excluded');
          continue;
        }
        if (!matchesRuntime(id, source.value)) {
          report('runtime');
          continue;
        }
        if (options?.dryRun) {
          report('eligible');
          continue;
        }
        report('rewritten');
        const hash = createHash('sha256')
          .update(relative(process.cwd(), id))
          .update('\0')
          .update(source.value)
          .digest('hex')
          .slice(0, 32);
        output ??= new MagicString(code);
        output.overwrite(
          source.start,
          source.end,
          JSON.stringify(`virtual-hostlib-${hash}.js`),
        );
      }
      return output
        ? {
            code: output.toString(),
            map: output.generateMap({
              hires: true,
              source: id,
              includeContent: true,
            }),
          }
        : null;
    },
  }),
);
