/**
 * @license
 * Adapted from @types/node@22.20.8
 * Copyright (c) Microsoft Corporation.
 * Modifications Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 * See node-LICENSE.txt and node-docs-LICENSE.txt in the package.
 */
import type * as Scope from './_internal/scope.cjs';
export type { AbortController, AbortSignal, AllowSharedBuffer, Blob, Buffer, BufferConstructor, BufferEncoding, ByteLengthQueuingStrategy, CompressionStream, Console, CountQueuingStrategy, CustomEvent, DOMException, DecompressionStream, ErrorConstructor, Event, EventListenerOptions, EventSource, EventSourceInit, EventTarget, File, FormData, Global, Headers, ImportMeta, MessageEvent, MessageEventInit, Navigator, NodeJS, NodeModule, NodeRequire, NonSharedBuffer, QueuingStrategy, ReadableByteStreamController, ReadableStream, ReadableStreamBYOBReader, ReadableStreamBYOBRequest, ReadableStreamDefaultController, ReadableStreamDefaultReader, ReadableWritablePair, Request, RequestInit, RequireResolve, Response, ResponseInit, Storage, TextDecoderStream, TextEncoderStream, TransformStream, TransformStreamDefaultController, URL, URLSearchParams, WebSocket, WebSocketInit, WritableStream, WritableStreamDefaultController, WritableStreamDefaultWriter, console, setImmediate, setTimeout } from './_internal/scope.cjs';
export type CommonJS = Pick<typeof Scope, "__dirname" | "__filename" | "exports" | "module" | "require">;
export type Globals = Omit<typeof Scope, keyof CommonJS | "global" | "default"> & {
  readonly globalThis: Globals;
  readonly global: Globals;
};
export declare const globals: Globals;
