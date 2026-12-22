/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { pathToFileURL } from 'node:url';
import node from '../../packages/node/package.json' with { type: 'json' };
import web from '../../packages/web/package.json' with { type: 'json' };
import workerd from '../../packages/workerd/package.json' with { type: 'json' };
import { upstream, webInputs } from '../dom/generate.ts';
import { lineSource, lines, projectNodeLines } from './node.ts';
import { node as types, undici } from './node-source.ts';
import { projectWeb } from './web.ts';
import { projectWorkerd, workerInputs } from './workerd.ts';

export const hosts = {
  web: {
    pkg: web,
    inputs: webInputs,
    project: projectWeb,
    license: new URL('LICENSE.txt', pathToFileURL(upstream)),
    notice: 'dom-LICENSE.txt',
  },
  node: {
    pkg: node,
    inputs: () => ({
      lines: Object.fromEntries(
        lines.map((line) => {
          const { node, undici } = lineSource(line);
          return [
            line,
            { '@types/node': node.version, 'undici-types': undici.version },
          ];
        }),
      ),
      '@types/node': types.version,
      'undici-types': undici.version,
    }),
    project: projectNodeLines,
    license: new URL(
      './LICENSE',
      import.meta.resolve('@types/node/package.json'),
    ),
    notice: 'node-LICENSE.txt',
  },
  workerd: {
    pkg: workerd,
    inputs: workerInputs,
    project: projectWorkerd,
    license: new URL('../../third_party/workerd/LICENSE', import.meta.url),
    notice: 'workerd-LICENSE.txt',
  },
} as const;

export type Host = keyof typeof hosts;
export const hostNames = Object.keys(hosts) as Host[];
