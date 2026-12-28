/**
 * @license
 * Adapted by hostlib from @types/node@24.19.5
 * Copyright (c) Microsoft Corporation.
 * SPDX-License-Identifier: MIT
 * See dist/LICENSES/node.txt and dist/LICENSES/node-docs.txt in the package.
 */

import type * as Scope from './_internal/scope.cjs';

export type {
  AbortController,
  AbortSignal,
  AllowSharedBuffer,
  Blob,
  Buffer,
  BufferConstructor,
  BufferEncoding,
  ByteLengthQueuingStrategy,
  CloseEvent,
  CloseEventInit,
  CompressionStream,
  Console,
  CountQueuingStrategy,
  CustomEvent,
  DOMException,
  DecompressionStream,
  ErrorConstructor,
  Event,
  EventListenerOptions,
  EventSource,
  EventSourceInit,
  EventTarget,
  File,
  FormData,
  Headers,
  ImportMeta,
  MessageEvent,
  MessageEventInit,
  Navigator,
  NodeJS,
  NodeModule,
  NodeRequire,
  NonSharedBuffer,
  QueuingStrategy,
  ReadableByteStreamController,
  ReadableStream,
  ReadableStreamBYOBReader,
  ReadableStreamBYOBRequest,
  ReadableStreamDefaultController,
  ReadableStreamDefaultReader,
  ReadableWritablePair,
  Request,
  RequestInit,
  RequireResolve,
  Response,
  ResponseInit,
  Storage,
  TextDecoderStream,
  TextEncoderStream,
  TransformStream,
  TransformStreamDefaultController,
  URL,
  URLPattern,
  URLPatternInit,
  URLPatternResult,
  URLSearchParams,
  WebSocket,
  WebSocketInit,
  WritableStream,
  WritableStreamDefaultController,
  WritableStreamDefaultWriter,
  console,
  setImmediate,
  setTimeout,
} from './_internal/scope.cjs';

export type CommonJS = Pick<
  typeof Scope,
  "__dirname" | "__filename" | "exports" | "module" | "require"
>;

export type Globals = Omit<typeof Scope, keyof CommonJS | "global" | "default"> & {
  readonly globalThis: Globals;
  readonly global: Globals;
} & import('./_internal/environment.cjs').ECMAScriptGlobals;

export declare const globals: Globals;
