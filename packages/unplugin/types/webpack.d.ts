/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import type { WebpackPluginInstance } from 'webpack';
import type { Options } from './options.js';

export type { Options };

declare const hostlib: (options?: Options) => WebpackPluginInstance;
export default hostlib;
