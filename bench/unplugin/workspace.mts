/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { readFileSync, realpathSync } from 'node:fs';

// Vite empties its output directories. Never run these fixtures in a checkout.
if (
  realpathSync(process.cwd()) !== realpathSync(import.meta.dirname) ||
  JSON.parse(readFileSync('package.json', 'utf8')).name !== 'hostlib-bench'
) {
  throw new Error(
    'Use a temporary consumer as described in bench/unplugin/README.md',
  );
}
