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
import { projectNodeLines } from './node.ts';
import { node as types, undici } from './node-source.ts';
import { projectWeb } from './web.ts';
import { projectWorkerd, workerInputs } from './workerd.ts';

export const hosts = {
  web: {
    pkg: web,
    inputs: webInputs,
    project: projectWeb,
    license: new URL('LICENSE.txt', pathToFileURL(upstream)),
    notice: 'LICENSES/dom.txt',
  },
  node: {
    pkg: node,
    inputs: () => ({
      '@types/node': types.version,
      'undici-types': undici.version,
    }),
    project: projectNodeLines,
    license: new URL(
      './LICENSE',
      import.meta.resolve('@types/node/package.json'),
    ),
    notice: 'LICENSES/node.txt',
  },
  workerd: {
    pkg: workerd,
    inputs: workerInputs,
    project: projectWorkerd,
    license: new URL('../../third_party/workerd/LICENSE', import.meta.url),
    notice: 'LICENSES/workerd.txt',
  },
} as const;

export type Host = keyof typeof hosts;
export const hostNames = Object.keys(hosts) as Host[];
