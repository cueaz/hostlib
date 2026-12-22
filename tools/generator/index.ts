/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { API } from 'typescript/sync';
import { emit } from './emit.ts';
import { type Host, hostNames, hosts } from './hosts.ts';

const isHost = (name: string): name is Host => Object.hasOwn(hosts, name);

const build = async (target = 'all') => {
  if (target !== 'all' && target !== 'cli' && !isHost(target))
    throw new Error(`Unknown target: ${target}`);
  using api = new API();
  const selected = isHost(target) ? [target] : hostNames;
  const entries = selected.flatMap((name) => hosts[name].project(api));
  await emit(api, entries, target === 'all' ? [...hostNames, 'cli'] : [target]);
};

await build(process.argv[2]);
