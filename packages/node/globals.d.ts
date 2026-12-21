/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

export type { Buffer } from './buffer.js';
export interface Globals {
  readonly globalThis: Globals;
  readonly Buffer: typeof import('./buffer.js').Buffer;
  readonly process: { cwd(): string; readonly version: string };
}
export declare const globals: Globals;
