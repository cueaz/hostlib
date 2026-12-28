/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

export const statement =
  "import {globals as page} from '@hostlib/web/globals/window';";

export const plugin = Object.fromEntries(
  await Promise.all(
    ['bun', 'vite', 'rollup', 'rolldown', 'esbuild', 'webpack', 'rspack'].map(
      async (name) => [
        name,
        (await import(`@hostlib/unplugin/${name}`)).default,
      ],
    ),
  ),
);
