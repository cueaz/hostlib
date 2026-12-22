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
} from '@hostlib/web/globals/window';
import { globals as worker } from '@hostlib/web/globals/worker';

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
(await import('@hostlib/web/globals/window')).Request;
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

import { globals as audio } from '@hostlib/web/globals/audio-worklet';
import { globals as dedicated } from '@hostlib/web/globals/dedicated-worker';
import { globals as service } from '@hostlib/web/globals/service-worker';
import { globals as shared } from '@hostlib/web/globals/shared-worker';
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
export type { ServiceWorkerGlobalScope } from '@hostlib/web/globals/dedicated-worker';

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

// @ts-expect-error The signal must implement the AbortSignal contract.
await readFile('hello.txt', { signal: {} });
// @ts-expect-error An arbitrary handle cannot substitute for a path.
await readFile({ fd: 42 });

import assert from '@hostlib/node/assert/strict';
import { createHash } from '@hostlib/node/crypto';
import { type FileHandle, open } from '@hostlib/node/fs/promises';
import type { AbortSignal, NodeJS as NodeTypes } from '@hostlib/node/globals';
import { createServer } from '@hostlib/node/http';
import { join } from '@hostlib/node/path';
import { cwd } from '@hostlib/node/process';
import { Readable } from '@hostlib/node/stream';
import { pipeline } from '@hostlib/node/stream/promises';
import { setTimeout as delay } from '@hostlib/node/timers/promises';
import { Worker } from '@hostlib/node/worker_threads';

const file: FileHandle = await open(join(cwd(), 'package.json'));
const controller = new node.AbortController();
const signal: AbortSignal = controller.signal;
(await readFile(file, { signal })).readUInt8(0);
(await readFile(file, { encoding: 'utf8', signal })).toUpperCase();
await file.close();
await delay(1, 'ready', { signal });
const source: NodeTypes.ReadableStream = Readable.from(['hello']);
await pipeline(source, createHash('sha256'), { signal });
createServer((request, response) => response.end(request.url));
new Worker('worker.js').postMessage(node.process.arch);
assert.equal(
  (await node.fetch('https://example.test', { signal })).status,
  200,
);
node.global.globalThis.process.memoryUsage().heapUsed.toFixed();
node.process.getBuiltinModule('node:fs/promises').open satisfies typeof open;
// @ts-expect-error CommonJS wrapper parameters are not properties of globalThis.
node.require;
// @ts-expect-error No ambient Node namespace.
export type LeakedNode = NodeJS.Process;
// @ts-expect-error No global AbortController.
new AbortController();
// @ts-expect-error No ambient built-ins from transitive dependencies.
await import('node:stream');
// @ts-expect-error Internal declaration modules are private.
await import('@hostlib/node/_internal/scope');

// @ts-expect-error The globals facade only exports a named runtime binding.
(await import('@hostlib/node/globals')).default;

import type { AssetModule } from '@hostlib/workerd/assets';
import { retryable } from '@hostlib/workerd/cloudflare/durable-objects';
import { EmailMessage } from '@hostlib/workerd/cloudflare/email';
import { httpServerHandler } from '@hostlib/workerd/cloudflare/node';
import type { Pipeline } from '@hostlib/workerd/cloudflare/pipelines';
import { connect } from '@hostlib/workerd/cloudflare/sockets';
import { NonRetryableError } from '@hostlib/workerd/cloudflare/workflows';

declare const assets: AssetModule;
declare const records: Pipeline<{ id: string }>;
assets.onRequest;
retryable(() => {});
new EmailMessage('from@example.test', 'to@example.test', 'hello');
httpServerHandler({ port: 8080 });
await records.send([{ id: '1' }]);
connect({ hostname: 'example.test', port: 443 }).close();
new NonRetryableError('invalid input');
// @ts-expect-error Asset patterns belong to the deployment's module loader.
await import('assets:example');
// @ts-expect-error Native Cloudflare module declarations stay private.
await import('cloudflare:sockets');

import * as fs22 from '@hostlib/node/v22/fs';
import { globals as node22 } from '@hostlib/node/v22/globals';
import * as fs24 from '@hostlib/node/v24/fs';
import { globals as node24 } from '@hostlib/node/v24/globals';

fs24.mkdtempDisposableSync('cache');
node24.process.getBuiltinModule('fs').mkdtempDisposableSync('cache');
// @ts-expect-error Node 22 lacks disposable temporary directories.
fs22.mkdtempDisposableSync('cache');
// @ts-expect-error Nested imports must resolve within the same Node line.
node22.process.getBuiltinModule('fs').mkdtempDisposableSync('cache');
// @ts-expect-error Versioned subpaths must keep their private scope hidden.
await import('@hostlib/node/v22/_internal/scope');
