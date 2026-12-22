/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import type { Buffer } from '../buffer.js';
export declare function readFile(path: string): Promise<Buffer<ArrayBuffer>>;
export declare function readFile(
  path: string,
  encoding: 'utf8',
): Promise<string>;
