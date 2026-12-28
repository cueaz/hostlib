/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import './workspace.mts';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import hostlib from '@hostlib/unplugin/rollup';
import { rollup } from 'rollup';

const rows = ['pair,enabled,candidates,phase,ms'];
const count = 1000;
const input = resolve('graph/main.js');
mkdirSync('graph', { recursive: true });
writeFileSync(
  input,
  Array.from(
    { length: count },
    (_, i) => `export {f as f${i}} from './m${i}.js';`,
  ).join('\n'),
);

const moduleAt = (i: number, candidates: number, change = 0) => {
  const binding =
    i < candidates
      ? "import {globals as page} from '@hostlib/web/globals/window';"
      : '';
  writeFileSync(
    `graph/m${i}.js`,
    binding +
      `export function f(){return [${i + change},${binding ? 'page' : 'globalThis'}.document.title]}`,
  );
};

for (const candidates of [0, 10, 1000]) {
  for (let i = 0; i < count; i++) moduleAt(i, candidates);
  for (let pair = -1; pair < 10; pair++) {
    for (const enabled of pair % 2 ? [false, true] : [true, false]) {
      moduleAt(0, candidates);
      let cache: import('rollup').RollupCache | undefined;
      let rewrites = 0;
      const plugins = [
        ...(enabled
          ? [
              hostlib({
                onDecision({ reason }) {
                  if (reason === 'rewritten') rewrites++;
                },
              }),
            ]
          : []),
        {
          name: 'resolve-web',
          resolveId(id: string) {
            if (id.startsWith('@hostlib/'))
              return fileURLToPath(import.meta.resolve(id));
          },
        },
      ];
      for (const phase of ['full', 'edit']) {
        if (phase === 'edit') moduleAt(0, candidates, 1000);
        const start = performance.now();
        const bundle = await rollup({
          input,
          plugins,
          cache,
          maxParallelFileOps: 64,
        });
        try {
          const result = await bundle.generate({
            format: 'es',
            sourcemap: true,
          });
          const ms = performance.now() - start;
          assert.equal(result.output[0].exports.length, count);
          if (phase === 'full')
            assert.equal(rewrites, enabled ? candidates : 0);
          if (pair >= 0)
            rows.push([pair, +enabled, candidates, phase, ms].join(','));
          cache = bundle.cache;
        } finally {
          await bundle.close();
        }
      }
    }
  }
}
writeFileSync('scale.csv', `${rows.join('\n')}\n`);
