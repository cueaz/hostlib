/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { plugin } from './plugin.mts';

const result = await Bun.build({
  entrypoints: ['./main.js'],
  outdir: process.argv[2],
  splitting: true,
  minify: true,
  target: 'browser',
  plugins: process.argv[3] === 'plugin' ? [plugin.bun()] : [],
});
if (!result.success) throw Error(String(result.logs));
