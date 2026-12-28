/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import './workspace.mts';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliCompressSync, gzipSync } from 'node:zlib';
import { rspack } from '@rspack/core';
import { build as esbuild } from 'esbuild';
import { rolldown } from 'rolldown';
import { rollup } from 'rollup';
import { build } from 'vite';
import webpack from 'webpack';
import { plugin, statement } from './plugin.mts';

const engines = [
  'rollup',
  'rolldown',
  'inline',
  'vite',
  'esbuild',
  'webpack',
  'rspack',
  'bun',
];

const cases = ['single', 'unused', 'lazy2', 'shared', 'lazy10'];
const out = resolve('bundles');

const put = (file: string, text: string) => writeFileSync(file, text);

const rows = [];
for (const shape of cases)
  for (const kind of ['import', 'local', 'direct', 'plugin']) {
    const binding =
      kind === 'import' || kind === 'plugin'
        ? statement
        : kind === 'local'
          ? 'const page=globalThis;'
          : '';
    const expr = kind === 'direct' ? 'globalThis' : 'page';
    const count = shape === 'lazy10' ? 10 : 2;
    const eager = shape === 'single' || shape === 'unused';
    put('shared.js', 'export const common={value:1}');
    for (let i = 0; i < count; i++) {
      put(
        `r${i}.js`,
        `${binding + (shape === 'shared' ? "import {common} from './shared.js';" : '')}export function run(){return [${i},${expr}===globalThis,${expr}.document.title${shape === 'shared' ? ',common.value' : ''}]}`,
      );
    }
    put(
      'main.js',
      eager
        ? `${binding}globalThis.run=()=>${shape === 'unused' ? '[0,true,document.title]' : `[0,${expr}===globalThis,${expr}.document.title]`}`
        : `globalThis.run=async i=>(await [${Array.from({ length: count }, (_, i) => `()=>import('./r${i}.js')`).join(',')}][i]()).run()`,
    );
    for (const engine of engines) {
      const id = [engine, shape, kind].join('-');
      const dir = join(out, id);
      mkdirSync(out, { recursive: true });
      mkdirSync(dir);
      const plugins =
        kind === 'plugin' && engine !== 'bun'
          ? [plugin[engine === 'inline' ? 'rolldown' : engine]()]
          : [];
      const input = resolve('main.js');
      const output = {
        dir,
        format: 'es' as const,
        entryFileNames: 'main.js',
        chunkFileNames: '[name]-[hash].js',
      };
      if (engine === 'rollup') {
        const b = await rollup({
          input,
          plugins: [
            ...plugins,
            {
              name: 'local',
              resolveId(s) {
                if (s.startsWith('@hostlib/'))
                  return {
                    id: fileURLToPath(import.meta.resolve(s)),
                    moduleSideEffects: false,
                  };
              },
            },
          ],
        });
        try {
          await b.write(output);
        } finally {
          await b.close();
        }
      } else if (engine === 'rolldown' || engine === 'inline') {
        const b = await rolldown({
          plugins,
          input,
          preserveEntrySignatures: false,
        });
        try {
          await b.write({
            ...output,
            strictExecutionOrder: true,
            minify: true,
            ...(engine === 'inline'
              ? {
                  codeSplitting: {
                    experimentalInlineCommonChunks: { maxSize: 256 },
                  },
                }
              : {}),
          });
        } finally {
          await b.close();
        }
      } else if (engine === 'vite') {
        await build({
          plugins,
          configFile: false,
          logLevel: 'error',
          publicDir: false,
          build: { outDir: dir, rolldownOptions: { input, output } },
        });
      } else if (engine === 'esbuild') {
        await esbuild({
          plugins,
          entryPoints: [input],
          outdir: dir,
          format: 'esm',
          splitting: true,
          bundle: true,
          minify: true,
        });
      } else if (engine === 'bun') {
        execFileSync(process.env.BUN ?? 'bun', ['bun.mts', dir, kind], {
          stdio: 'pipe',
        });
      } else {
        const config = {
          plugins,
          mode: 'production' as const,
          entry: input,
          devtool: false as const,
          output: { path: dir, filename: 'main.js', chunkFilename: '[id].js' },
        };
        await new Promise<void>((yes, no) => {
          const finish = (error: unknown, stats?: { hasErrors(): boolean }) => {
            if (error || !stats || stats.hasErrors())
              no(error ?? new Error(String(stats)));
            else yes();
          };
          if (engine === 'webpack') webpack(config, finish);
          else rspack(config, finish);
        });
      }
      const files = readdirSync(dir).filter((f) => f.endsWith('.js'));
      const bytes = files.map((f) => readFileSync(join(dir, f)));
      const size = (fn: (x: Buffer) => Buffer) =>
        bytes.reduce((n, b) => n + fn(b).length, 0);
      rows.push({
        id,
        engine,
        shape,
        kind,
        chunks: files.length,
        raw: size((x) => x),
        gzip: size((x) => gzipSync(x, { level: 9 })),
        br: size((x) => brotliCompressSync(x)),
      });
    }
  }
put('build.json', JSON.stringify(rows));
