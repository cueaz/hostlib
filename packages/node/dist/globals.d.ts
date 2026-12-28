/**
 * @license
 * Adapted by hostlib from @types/node@26.6.12
 * Copyright (c) Microsoft Corporation.
 * SPDX-License-Identifier: MIT
 * See dist/LICENSES/node.txt and dist/LICENSES/node-docs.txt in the package.
 */

import type * as Scope from './_internal/scope.cjs';

export type {
  AbortController,
  AbortSignal,
  AddEventListenerOptions,
  AllowSharedBuffer,
  Blob,
  BlobPropertyBag,
  BroadcastChannel,
  Buffer,
  BufferConstructor,
  BufferEncoding,
  ByteLengthQueuingStrategy,
  CloseEvent,
  CloseEventInit,
  CompressionStream,
  Console,
  CountQueuingStrategy,
  Crypto,
  CryptoKey,
  CustomEvent,
  DOMException,
  DecompressionStream,
  ErrorConstructor,
  ErrorEvent,
  ErrorEventInit,
  Event,
  EventListener,
  EventListenerObject,
  EventListenerOptions,
  EventSource,
  EventSourceInit,
  EventTarget,
  File,
  FilePropertyBag,
  FormData,
  Headers,
  ImportMeta,
  MessageChannel,
  MessageEvent,
  MessageEventInit,
  MessagePort,
  Navigator,
  NodeJS,
  NodeModule,
  NodeRequire,
  NonSharedBuffer,
  Performance,
  PerformanceEntry,
  PerformanceMark,
  PerformanceMeasure,
  PerformanceObserver,
  PerformanceObserverEntryList,
  PerformanceResourceTiming,
  QueuingStrategy,
  QuotaExceededError,
  QuotaExceededErrorOptions,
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
  SubtleCrypto,
  TextDecoder,
  TextDecoderStream,
  TextEncoder,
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
  process,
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
