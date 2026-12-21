#!/usr/bin/env node
/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import manifest from './dist/manifest.json' with { type: 'json' };

const usage = `hostlib list
hostlib find <name>
hostlib diff <left> <right>

Compare declared global names only. Shared names do not imply compatibility.`;

const run = ([command, ...args]) => {
  const [left, right] = args;
  const entries = Object.entries(manifest);
  if (!command || command === '--help') return usage;
  if (command === 'list' && !args.length) {
    return entries.map(([path, api]) => `${path}  ${api.source}`).join('\n');
  }
  if (command === 'find' && args.length === 1) {
    const results = entries.flatMap(([path, api]) => {
      const matches = [];
      if (api.globals?.includes(left)) matches.push(`globals.${left}`);
      if (api.exports?.includes(left)) matches.push(`export ${left}`);
      if (api.types.includes(left)) matches.push(`type ${left}`);
      return matches.length ? [`@hostlib/${path}  ${matches.join(', ')}`] : [];
    });
    return results.join('\n') || `No declaration for ${left}`;
  }
  if (command === 'diff' && args.length === 2) {
    const a = manifest[left]?.globals;
    const b = manifest[right]?.globals;
    if (a && b) {
      const removed = new Set(a).difference(new Set(b));
      const added = new Set(b).difference(new Set(a));
      return [
        `- ${left} only (${removed.size})`,
        ...removed.values().map((name) => `- ${name}`),
        `+ ${right} only (${added.size})`,
        ...added.values().map((name) => `+ ${name}`),
      ].join('\n');
    }
  }
  process.exitCode = 1;
  return usage;
};

console.log(run(process.argv.slice(2)));
