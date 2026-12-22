/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import type { Entry } from './graph.ts';
import { banner } from './notices.ts';

export const runtimeModule = ({ native, surface }: Entry) => {
  const builtin = native?.startsWith('node:');
  const runtime =
    surface.exports.length === 0 && !native
      ? 'export {};\n'
      : builtin
        ? `export * from '${native}';\nexport { default } from '${native}';\n`
        : native
          ? `export { ${surface.exports.join(', ')} } from '${native}';\n`
          : 'export const globals = globalThis;\n';
  return `${banner()}\n${runtime}`;
};
