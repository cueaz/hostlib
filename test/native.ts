/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

// Check the public subset against installed Node declarations, independently
// of the source declarations used to build hostlib.
import { Buffer } from 'node:buffer';
import { readFile } from 'node:fs/promises';
import type * as buffer from '@hostlib/node/buffer';
import type * as fs from '@hostlib/node/fs/promises';
import type { Globals } from '@hostlib/node/globals';

Buffer satisfies typeof buffer.Buffer;
readFile satisfies typeof fs.readFile;
globalThis satisfies Globals;
