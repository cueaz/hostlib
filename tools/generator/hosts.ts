/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { pathToFileURL } from 'node:url';
import node from '../../packages/node/package.json' with { type: 'json' };
import web from '../../packages/web/package.json' with { type: 'json' };
import workerd from '../../packages/workerd/package.json' with { type: 'json' };
import { upstream } from '../dom/generate.ts';
import { projectNode } from './node.ts';
import { projectWeb } from './web.ts';
import { projectWorkerd } from './workerd.ts';

export const hosts = {
  web: {
    pkg: web,
    project: projectWeb,
    license: new URL('LICENSE.txt', pathToFileURL(upstream)),
    notice: 'dom-LICENSE.txt',
  },
  node: {
    pkg: node,
    project: projectNode,
    license: new URL(
      './LICENSE',
      import.meta.resolve('@types/node/package.json'),
    ),
    notice: 'node-LICENSE.txt',
  },
  workerd: {
    pkg: workerd,
    project: projectWorkerd,
    license: new URL('../contracts/workerd-LICENSE.txt', import.meta.url),
    notice: 'workerd-LICENSE.txt',
  },
} as const;

export type Host = keyof typeof hosts;
export const hostNames = Object.keys(hosts) as Host[];
