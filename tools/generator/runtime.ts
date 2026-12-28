/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import type { Entry } from './graph.ts';
import { banner } from './notices.ts';

const runtimeBody = ({ native, surface }: Entry) => {
  if (!native) {
    return surface.exports.length
      ? 'export const globals = globalThis;'
      : 'export {};';
  }

  if (native.startsWith('node:')) {
    return `export * from '${native}';\nexport { default } from '${native}';`;
  }

  return `export { ${surface.exports.join(', ')} } from '${native}';`;
};

export const runtimeModule = (entry: Entry) =>
  `${banner()}\n${runtimeBody(entry)}\n`;
