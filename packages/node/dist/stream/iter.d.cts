/**
 * @license
 * Adapted from @types/node@26.6.11
 * Copyright (c) Microsoft Corporation.
 * Modifications Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 * See dist/node-LICENSE.txt and dist/node-docs-LICENSE.txt in the package.
 */
import { AbortSignal, NodeJS, ReadableStream, WritableStream } from "../_internal/scope.cjs";
import { Abortable } from "../events.cjs";
import { Readable, Writable } from "../stream.cjs";
export declare const broadcastProtocol: unique symbol;
export declare const drainableProtocol: unique symbol;
export declare const shareProtocol: unique symbol;
export declare const shareSyncProtocol: unique symbol;
export declare const toAsyncStreamable: unique symbol;
export declare const toStreamable: unique symbol;
export type Source =
        | string
        | ArrayBufferLike
        | ArrayBufferView
        | Iterable<SyncSource>
        | AsyncIterable<Source>
        | Streamable
        | AsyncStreamable;
export type SyncSource = string | ArrayBufferLike | ArrayBufferView | Iterable<SyncSource> | Streamable;
export type Transform = StatelessTransformFn | StatefulTransform;
export type SyncTransform = SyncStatelessTransformFn | SyncStatefulTransform;
export type TransformResult =
        | string
        | ArrayBufferLike
        | ArrayBufferView
        | Iterable<SyncTransformResult>
        | AsyncIterable<TransformResult>;
export type SyncTransformResult = string | ArrayBufferLike | ArrayBufferView | Iterable<SyncTransformResult>;
export interface AsyncStreamable {
        [toAsyncStreamable](): Source;
    }
export interface Broadcastable {
        [broadcastProtocol](options: BroadcastOptions): Broadcast;
    }
export interface Drainable {
        [drainableProtocol](): Promise<boolean> | null;
    }
export interface Shareable {
        [shareProtocol](options: ShareOptions): Share;
    }
export interface Streamable {
        [toStreamable](): SyncSource;
    }
export interface SyncShareable {
        [shareSyncProtocol](options: ShareSyncOptions): SyncShare;
    }
export type BackpressurePolicy = "strict" | "unbounded" | "drop-oldest" | "drop-newest";
export type ByteReadableStream = AsyncIterable<Uint8Array[]>;
export type SyncByteReadableStream = Iterable<Uint8Array[]>;
export interface WriteOptions {
        signal?: AbortSignal;
    }
export interface PushStreamOptions {
        budget?: number;
        backpressure?: BackpressurePolicy;
        signal?: AbortSignal;
    }
export interface PullOptions {
        signal?: AbortSignal;
    }
export interface PipeToOptions {
        signal?: AbortSignal;
        preventClose?: boolean;
        preventFail?: boolean;
    }
export interface PipeToSyncOptions {
        preventClose?: boolean;
        preventFail?: boolean;
    }
export interface ConsumeOptions {
        signal?: AbortSignal;
        limit?: number;
    }
export interface ConsumeSyncOptions {
        limit?: number;
    }
export interface TextConsumeOptions extends ConsumeOptions {
        encoding?: string;
    }
export interface TextConsumeSyncOptions extends ConsumeSyncOptions {
        encoding?: string;
    }
export interface MergeOptions {
        signal?: AbortSignal;
    }
export interface BroadcastOptions {
        budget?: number;
        backpressure?: BackpressurePolicy;
        signal?: AbortSignal;
    }
export interface ShareOptions {
        budget?: number;
        backpressure?: BackpressurePolicy;
        signal?: AbortSignal;
    }
export interface ShareSyncOptions {
        budget?: number;
        backpressure?: BackpressurePolicy;
    }
export interface DuplexDirectionOptions {
        budget?: number;
        backpressure?: BackpressurePolicy;
    }
export interface DuplexOptions {
        highWaterMark?: number;
        backpressure?: BackpressurePolicy;
        a?: DuplexDirectionOptions;
        b?: DuplexDirectionOptions;
        signal?: AbortSignal;
    }
export interface TransformCallbackOptions {
        signal: AbortSignal;
    }
export interface StatelessTransformFn {
        (
            chunks: Uint8Array[] | null,
            options: TransformCallbackOptions,
        ): Promise<TransformResult | null> | TransformResult | null;
    }
export interface SyncStatelessTransformFn {
        (chunks: Uint8Array[] | null): SyncTransformResult | null;
    }
export interface StatefulTransform {
        transform(
            source: AsyncIterable<Uint8Array[] | null>,
            options: TransformCallbackOptions,
        ): AsyncIterable<TransformResult>;
    }
export interface SyncStatefulTransform {
        transform(source: Iterable<Uint8Array[] | null>): Iterable<SyncTransformResult>;
    }
export interface PushWriter extends Writer, Drainable {}
export interface PushStreamResult {
        writer: PushWriter;
        readable: ByteReadableStream;
    }
export interface BroadcastWriter extends Writer, Drainable {}
export interface BroadcastResult {
        writer: BroadcastWriter;
        broadcast: Broadcast;
    }
export interface Writer extends Disposable, AsyncDisposable {
        readonly canWrite: boolean | null;
        write(chunk: Uint8Array | string, options?: WriteOptions): Promise<void>;
        writev(chunks: Array<Uint8Array | string>, options?: WriteOptions): Promise<void>;
        writeSync(chunk: Uint8Array | string): boolean;
        writevSync(chunks: Array<Uint8Array | string>): boolean;
        end(options?: WriteOptions): Promise<number>;
        endSync(): number;
        fail(reason?: any): void;
    }
export interface PartialWriter extends Partial<Writer> {
        write(chunk: Uint8Array | string, options?: WriteOptions): Promise<void>;
    }
export interface SyncWriter extends Disposable {
        readonly canWrite: boolean | null;
        writeSync(chunk: Uint8Array | string): number;
        writevSync(chunks: Array<Uint8Array | string>): number;
        endSync(): number;
        fail(reason?: any): void;
    }
export interface PartialSyncWriter extends Partial<SyncWriter> {
        writeSync(chunk: Uint8Array | string): number;
    }
export interface Broadcast extends Disposable {
        readonly consumerCount: number;
        push(...args: any[]): ByteReadableStream;
        cancel(reason?: any): void;
    }
export interface Share extends Disposable {
        readonly consumerCount: number;
        pull(...args: any[]): ByteReadableStream;
        cancel(reason?: any): void;
    }
export interface SyncShare extends Disposable {
        readonly consumerCount: number;
        pull(...args: any): SyncByteReadableStream;
        cancel(reason?: any): void;
    }
export interface DuplexChannel extends AsyncDisposable {
        readonly writer: Writer;
        readonly readable: ByteReadableStream;
        close(): Promise<void>;
    }
export declare function push(...transforms: Transform[]): PushStreamResult;
export declare function push(...args: [...transforms: Transform[], options: PushStreamOptions]): PushStreamResult;
export declare function from(input: Source): ByteReadableStream;
export declare function fromSync(input: SyncSource): SyncByteReadableStream;
export declare function pull(source: Source, ...transforms: Transform[]): ByteReadableStream;
export declare function pull(
        source: Source,
        ...args: [...transforms: Transform[], options: PullOptions]
    ): ByteReadableStream;
export declare function pullSync(source: SyncSource, ...transforms: SyncTransform[]): SyncByteReadableStream;
export declare function pipeTo(source: Source, writer: PartialWriter, options?: PipeToOptions): Promise<number>;
export declare function pipeTo(source: Source, ...args: [...transforms: Transform[], writer: PartialWriter]): Promise<number>;
export declare function pipeTo(
        source: Source,
        ...args: [...transforms: Transform[], writer: PartialWriter, options: PipeToOptions]
    ): Promise<number>;
export declare function pipeToSync(source: SyncSource, writer: PartialSyncWriter, options?: PipeToSyncOptions): number;
export declare function pipeToSync(
        source: SyncSource,
        ...args: [...transforms: SyncTransform[], writer: PartialSyncWriter]
    ): number;
export declare function pipeToSync(
        source: SyncSource,
        ...args: [...transforms: SyncTransform[], writer: PartialSyncWriter, options: PipeToSyncOptions]
    ): number;
export declare function bytes(source: Source, options?: ConsumeOptions): Promise<Uint8Array>;
export declare function bytesSync(source: SyncSource, options?: ConsumeSyncOptions): Uint8Array;
export declare function text(source: Source, options?: TextConsumeOptions): Promise<string>;
export declare function textSync(source: SyncSource, options?: TextConsumeSyncOptions): string;
export declare function arrayBuffer(source: Source, options?: ConsumeOptions): Promise<ArrayBuffer>;
export declare function arrayBufferSync(source: SyncSource, options?: ConsumeSyncOptions): ArrayBuffer;
export declare function array(source: Source, options?: ConsumeOptions): Promise<Uint8Array[]>;
export declare function arraySync(source: SyncSource, options?: ConsumeSyncOptions): Uint8Array[];
export declare function tap(callback: StatelessTransformFn): StatelessTransformFn;
export declare function tapSync(callback: SyncStatelessTransformFn): SyncStatelessTransformFn;
export declare function merge(...sources: Source[]): ByteReadableStream;
export declare function merge(...args: [...sources: Source[], options: MergeOptions]): ByteReadableStream;
export declare function ondrain(drainable: any): Promise<boolean> | null;
export declare function broadcast(options?: BroadcastOptions): BroadcastResult;
export declare function share(source: Source, options?: ShareOptions): Share;
export declare function shareSync(source: SyncSource, options?: ShareSyncOptions): SyncShare;
export declare function duplex(options?: DuplexOptions): [DuplexChannel, DuplexChannel];
export declare namespace Broadcast {
        /**
         * Create a `Broadcast` from an existing source. The source is consumed
         * automatically and pushed to all subscribers.
         * @since v25.9.0
         * @param options Same as `broadcast()`.
         */
        function from(
            input: ByteReadableStream | SyncByteReadableStream | Broadcastable,
            options?: BroadcastOptions,
        ): BroadcastResult;
    }
export declare namespace Share {
        /**
         * Create a `Share` from an existing source.
         * @since v25.9.0
         * @param options Same as `share()`.
         */
        function from(input: ByteReadableStream | SyncByteReadableStream | Shareable, options?: ShareOptions): Share;
    }
export declare namespace SyncShare {
        /**
         * @since v25.9.0
         */
        function from(input: SyncByteReadableStream | SyncShareable, options?: ShareSyncOptions): SyncShare;
    }
/**
     * Converts a classic Readable stream (or duck-typed equivalent) into a
     * stream/iter async iterable source that can be passed to `from()`,
     * `pull()`, `text()`, etc.
     *
     * If the object implements the `toAsyncStreamable` protocol (as
     * `stream.Readable` does), that protocol is used. Otherwise, the function
     * duck-types on `read()`, `on()`, and `off()` (EventEmitter) and wraps the
     * stream with a batched async iterator.
     *
     * The result is cached per instance -- calling `fromReadable()` twice with the
     * same stream returns the same iterable.
     *
     * For object-mode or encoded Readable streams, chunks are automatically
     * normalized to `Uint8Array`.
     *
     * ```js
     * import { Readable } from 'node:stream';
     * import { fromReadable, text } from 'node:stream/iter';
     *
     * const readable = new Readable({
     *   read() { this.push('hello world'); this.push(null); },
     * });
     *
     * const result = await text(fromReadable(readable));
     * console.log(result); // 'hello world'
     * ```
     * @since v26.1.0
     * @experimental
     * @param readable A classic Readable stream or any object
     * with `read()`, `on()` and `off()` methods.
     * @returns A stream/iter async iterable source.
     */
export declare function fromReadable(readable: NodeJS.ReadableStream): ByteReadableStream;
export interface FromWritableOptions {
        backpressure?: BackpressurePolicy | undefined;
    }
/**
     * Creates a stream/iter Writer adapter from a classic Writable stream (or
     * duck-typed equivalent). The adapter can be passed to `pipeTo()` as a
     * destination.
     *
     * Since all writes on a classic Writable are fundamentally asynchronous,
     * the synchronous Writer methods (`writeSync`, `writevSync`, `endSync`) always
     * return `false` or `-1`, deferring to the async path. The per-write
     * `options.signal` parameter from the Writer interface is also ignored.
     *
     * The result is cached per instance and backpressure policy -- calling
     * `fromWritable()` twice with the same stream and `backpressure` option returns
     * the same Writer.
     *
     * For duck-typed streams that do not expose `writableHighWaterMark`,
     * `writableLength`, or similar properties, sensible defaults are used.
     * Object-mode writables (if detectable) are rejected since the Writer
     * interface is bytes-only.
     *
     * ```js
     * import { Writable } from 'node:stream';
     * import { from, fromWritable, pipeTo } from 'node:stream/iter';
     *
     * const writable = new Writable({
     *   write(chunk, encoding, cb) { console.log(chunk.toString()); cb(); },
     * });
     *
     * await pipeTo(from('hello world'),
     *              fromWritable(writable, { backpressure: 'unbounded' }));
     * ```
     * @since v26.1.0
     * @experimental
     * @param writable A classic Writable stream or any object
     * with `write()` and `on()` methods.
     * @returns A stream/iter Writer adapter.
     */
export declare function fromWritable(writable: NodeJS.WritableStream, options?: FromWritableOptions): Writer;
export interface ToReadableOptions extends Abortable {
        highWaterMark?: number | undefined;
    }
/**
     * Creates a byte-mode `stream.Readable` from an `AsyncIterable<Uint8Array[]>`
     * (the native batch format used by the stream/iter API). Each `Uint8Array` in a
     * yielded batch is pushed as a separate chunk into the Readable.
     *
     * ```js
     * import { createWriteStream } from 'node:fs';
     * import { from, pull, toReadable } from 'node:stream/iter';
     * import { compressGzip } from 'node:zlib/iter';
     *
     * const source = pull(from('hello world'), compressGzip());
     * const readable = toReadable(source);
     *
     * readable.pipe(createWriteStream('output.gz'));
     * ```
     * @since v26.1.0
     * @experimental
     * @param source An `AsyncIterable<Uint8Array[]>` source, such as
     * the return value of `pull()` or `from()`.
     */
export declare function toReadable(source: Source, options?: ToReadableOptions): Readable;
export interface ToReadableSyncOptions {
        highWaterMark?: number | undefined;
    }
/**
     * Creates a byte-mode `stream.Readable` from a synchronous
     * `Iterable<Uint8Array[]>`. The `_read()` method pulls from the iterator
     * synchronously, so data is available immediately via `readable.read()`.
     *
     * ```js
     * import { fromSync, toReadableSync } from 'node:stream/iter';
     *
     * const source = fromSync('hello world');
     * const readable = toReadableSync(source);
     *
     * console.log(readable.read().toString()); // 'hello world'
     * ```
     * @since v26.1.0
     * @experimental
     * @param source An `Iterable<Uint8Array[]>` source, such as the
     * return value of `pullSync()` or `fromSync()`.
     */
export declare function toReadableSync(source: SyncSource, options?: ToReadableSyncOptions): Readable;
/**
     * Creates a classic `stream.Writable` backed by a stream/iter Writer.
     *
     * Each `_write()` / `_writev()` call attempts the Writer's synchronous method
     * first (`writeSync` / `writevSync`), falling back to the async method if the
     * sync path returns `false`. Similarly, `_final()` tries `endSync()`
     * before `end()`. When the sync path succeeds, the callback is deferred via
     * `queueMicrotask` to preserve the async resolution contract.
     *
     * The Writable's `highWaterMark` is set to `Number.MAX_SAFE_INTEGER` to
     * effectively disable its internal buffering, allowing the underlying Writer
     * to manage backpressure directly.
     *
     * ```js
     * import { push, toWritable } from 'node:stream/iter';
     *
     * const { writer, readable } = push();
     * const writable = toWritable(writer);
     *
     * writable.write('hello');
     * writable.end();
     * ```
     * @since v26.1.0
     * @experimental
     * @param writer A stream/iter Writer. Only the `write()` method is
     * required; `end()`, `fail()`, `writeSync()`, `writevSync()`, `endSync()`,
     * and `writev()` are optional.
     */
export declare function toWritable(writer: PartialWriter): Writable;
export declare namespace Stream {
        export {
            array,
            arrayBuffer,
            arrayBufferSync,
            arraySync,
            broadcast,
            broadcastProtocol,
            bytes,
            bytesSync,
            drainableProtocol,
            duplex,
            from,
            fromSync,
            merge,
            ondrain,
            pipeTo,
            pipeToSync,
            pull,
            pullSync,
            push,
            share,
            shareProtocol,
            shareSync,
            shareSyncProtocol,
            tap,
            tapSync,
            text,
            textSync,
            toAsyncStreamable,
            toStreamable,
        };
    }
