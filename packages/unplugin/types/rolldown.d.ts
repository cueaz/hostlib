/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import type { Plugin } from 'rolldown';
import type { Options } from './options.js';

export type { Options };

declare const hostlib: (options?: Options) => Plugin;
export default hostlib;
