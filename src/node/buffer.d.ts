/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

export interface Buffer extends Uint8Array<ArrayBuffer> {
  toString(encoding?: 'utf8' | 'hex' | 'base64'): string;
}
export declare const Buffer: {
  from(input: string, encoding?: 'utf8' | 'hex' | 'base64'): Buffer;
  isBuffer(value: unknown): value is Buffer;
};
