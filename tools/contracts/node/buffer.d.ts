/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

export interface Buffer<T extends ArrayBufferLike = ArrayBufferLike>
  extends Uint8Array<T> {
  toString(encoding?: 'utf8' | 'hex' | 'base64'): string;
}
export declare const Buffer: {
  from(
    input: string,
    encoding?: 'utf8' | 'hex' | 'base64',
  ): Buffer<ArrayBuffer>;
  isBuffer(value: unknown): value is Buffer;
};
