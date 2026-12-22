/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

// Compare each family in its own symbol space. Unique symbols in native
// streams and private fields in classes intentionally have nominal identity.
import { Buffer } from 'node:buffer';
import { type FileHandle, open, readFile } from 'node:fs/promises';
import * as buffer from '@hostlib/node/buffer';
import * as fs from '@hostlib/node/fs/promises';
import { globals } from '@hostlib/node/globals';

Buffer satisfies typeof buffer.Buffer;
buffer.Buffer satisfies typeof Buffer;
const native: FileHandle = await open('package.json');
const isolated: fs.FileHandle = await fs.open('package.json');
const signal = new AbortController().signal;
const localSignal = new globals.AbortController().signal;
const raw = await readFile(native, { signal });
const local = await fs.readFile(isolated, { signal: localSignal });
raw satisfies typeof local;
local satisfies typeof raw;
(await fs.readFile(isolated, { signal, encoding: 'utf8' })) satisfies string;
(await readFile(native, {
  signal: localSignal,
  encoding: 'utf8',
})) satisfies string;
globals.process.version satisfies typeof process.version;
process.cwd satisfies typeof globals.process.cwd;
