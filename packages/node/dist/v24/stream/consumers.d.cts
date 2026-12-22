/**
 * @license
 * Adapted from @types/node@24.19.5
 * Copyright (c) Microsoft Corporation.
 * Modifications Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 * See node-LICENSE.txt and node-docs-LICENSE.txt in the package.
 */
import { Blob, NodeJS, ReadableStream } from "../_internal/scope.cjs";
import { Blob as NodeBlob, NonSharedBuffer } from "../buffer.cjs";
import { ReadableStream as WebReadableStream } from "./web.cjs";
/**
     * @since v16.7.0
     * @returns Fulfills with an `ArrayBuffer` containing the full contents of the stream.
     */
export declare function arrayBuffer(stream: WebReadableStream | NodeJS.ReadableStream | AsyncIterable<any>): Promise<ArrayBuffer>;
/**
     * @since v16.7.0
     * @returns Fulfills with a `Blob` containing the full contents of the stream.
     */
export declare function blob(stream: WebReadableStream | NodeJS.ReadableStream | AsyncIterable<any>): Promise<NodeBlob>;
/**
     * @since v16.7.0
     * @returns Fulfills with a `Buffer` containing the full contents of the stream.
     */
export declare function buffer(stream: WebReadableStream | NodeJS.ReadableStream | AsyncIterable<any>): Promise<NonSharedBuffer>;
/**
     * @since v24.14.0
     * @returns Fulfills with a `Uint8Array` containing the full contents of the stream.
     */
export declare function bytes(
        stream: WebReadableStream | NodeJS.ReadableStream | AsyncIterable<any>,
    ): Promise<NodeJS.NonSharedUint8Array>;
/**
     * @since v16.7.0
     * @returns Fulfills with the contents of the stream parsed as a
     * UTF-8 encoded string that is then passed through `JSON.parse()`.
     */
export declare function json(stream: WebReadableStream | NodeJS.ReadableStream | AsyncIterable<any>): Promise<unknown>;
/**
     * @since v16.7.0
     * @returns Fulfills with the contents of the stream parsed as a UTF-8 encoded string.
     */
export declare function text(stream: WebReadableStream | NodeJS.ReadableStream | AsyncIterable<any>): Promise<string>;
