/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { API } from 'typescript/sync';
import { emit } from './emit.ts';
import { projectNode } from './node.ts';
import { projectWeb } from './web.ts';

const build = async (target = 'all') => {
  if (
    target !== 'web' &&
    target !== 'node' &&
    target !== 'cli' &&
    target !== 'all'
  )
    throw new Error(`Unknown target: ${target}`);
  using api = new API();
  const entries = [
    ...(target === 'node'
      ? []
      : [projectWeb(api, 'window'), projectWeb(api, 'worker')]),
    ...(target === 'web' ? [] : projectNode(api)),
  ];
  await emit(
    api,
    entries,
    target === 'all' ? ['web', 'node', 'cli'] : [target],
  );
};
await build(process.argv[2]);
