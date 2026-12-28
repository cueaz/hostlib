/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */
import { banner } from './notices.js';
const runtimeBody = ({ native, surface }) => {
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
export const runtimeModule = (entry) => `${banner()}\n${runtimeBody(entry)}\n`;
