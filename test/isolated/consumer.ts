/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { Buffer } from '@hostlib/node/buffer';
import { readFile } from '@hostlib/node/fs/promises';
import { globals as node } from '@hostlib/node/globals';
import {
  type Request as PageRequest,
  globals as page,
  type RequestInit,
} from '@hostlib/web/window';
import { globals as worker } from '@hostlib/web/worker';

const options: RequestInit = { method: 'GET' };
const request: PageRequest = new page.Request('/', options);
page.fetch(request);
page.document.querySelector('input')?.value;
page.addEventListener('click', (event) => event.clientX);
worker.postMessage(await (await worker.fetch('/')).text());
worker.self.postMessage('ready');
const data: Buffer = node.Buffer.from(await readFile('hello.txt', 'utf8'));
Buffer.isBuffer(data);
(await readFile('hello.txt')).toString('hex');

// @ts-expect-error No implicit host bindings.
document.title;
// @ts-expect-error No Node globals.
process.cwd();
// @ts-expect-error No implicit Web constructors.
new Request('/');
// @ts-expect-error No ambient native module specifier.
await import('node:buffer');
// @ts-expect-error A worker has no document.
worker.self.document;
// @ts-expect-error No Node API on window.
page.document.defaultView?.process;
// @ts-expect-error Native constructor is on globals, not the ESM namespace.
(await import('@hostlib/web/window')).Request;
// @ts-expect-error Unknown encoding.
await readFile('hello.txt', 'unknown');

page.name = 'editor';
worker.onmessage = (event) => worker.postMessage(event.data);
// @ts-expect-error A readonly host property stays readonly.
page.document = new page.Document();

declare const candidate: unknown;
if (Buffer.isBuffer(candidate)) {
  candidate.buffer satisfies ArrayBufferLike;
  // @ts-expect-error A successful guard still permits shared backing storage.
  candidate.buffer satisfies ArrayBuffer;
}
Buffer.from('text').buffer satisfies ArrayBuffer;
(await readFile('hello.txt')).buffer satisfies ArrayBuffer;
