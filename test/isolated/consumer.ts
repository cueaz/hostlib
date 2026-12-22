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

import { globals as audio } from '@hostlib/web/audio-worklet';
import { globals as dedicated } from '@hostlib/web/dedicated-worker';
import { globals as service } from '@hostlib/web/service-worker';
import { globals as shared } from '@hostlib/web/shared-worker';
import { WorkerEntrypoint } from '@hostlib/workerd/cloudflare/workers';
import { globals as cf, type ExportedHandler } from '@hostlib/workerd/globals';

dedicated.postMessage('ready');
shared.onconnect = (event) => event.ports[0]?.start();
service.clients.claim();
audio.registerProcessor(
  'meter',
  class extends audio.AudioWorkletProcessor {
    process() {
      return true;
    }
  },
);
// @ts-expect-error Dedicated workers do not have service worker clients.
dedicated.clients;

// @ts-expect-error Dedicated workers exclude service-worker-only types.
export type { ServiceWorkerGlobalScope } from '@hostlib/web/dedicated-worker';

// @ts-expect-error Shared workers use ports.
shared.postMessage('wrong');
// @ts-expect-error No DOM in a worklet.
audio.document;
// @ts-expect-error No implicit Cloudflare module.
await import('cloudflare:workers');
// @ts-expect-error Cloudflare is not a browser Window.
cf.document;
export const handler = {
  async fetch(request, env, ctx) {
    ctx.waitUntil(Promise.resolve());
    return new cf.Response(env.message + request.url);
  },
} satisfies ExportedHandler<{ message: string }>;
export class Example extends WorkerEntrypoint<{ message: string }> {
  override async fetch() {
    return new cf.Response(this.env.message);
  }
}
Buffer.alloc(16).writeUInt32BE(42);
Buffer.from('message', 'utf16le').toString('base64url');
(await readFile('hello.txt', { encoding: 'latin1' })).toUpperCase();
(await readFile(Buffer.from('hello.txt'))).readUInt16LE();
// @ts-expect-error The service worker profile must not leak a browser Document.
service.document;
// @ts-expect-error A Cloudflare handler context is injected, not global.
cf.ctx;

// @ts-expect-error Unmodeled abort signals cannot be silently accepted.
await readFile('hello.txt', { signal: {} });
// @ts-expect-error An arbitrary handle cannot substitute for a path.
await readFile({ fd: 42 });
