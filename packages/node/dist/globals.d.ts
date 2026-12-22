/// <reference lib="esnext.float16" />
// Adapted by hostlib from @types/node@26.6.11. See node-LICENSE.txt.
export type { Buffer } from './buffer.js';
export interface Globals {
  readonly globalThis: Globals;
  readonly Buffer: typeof import('./buffer.js').Buffer;
  readonly process: { cwd(): string; readonly version: string; };
}
export declare const globals: Globals;
