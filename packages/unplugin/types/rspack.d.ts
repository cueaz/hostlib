/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import type { RspackPluginInstance } from '@rspack/core';
import type { Options } from './options.js';

export type { Options };

declare const hostlib: (options?: Options) => RspackPluginInstance;
export default hostlib;
