/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import type { BunPlugin } from 'bun';
import type { Options } from './options.js';

export type { Options };

declare const hostlib: (options?: Options) => BunPlugin;
export default hostlib;
