/**
 * @license
 * Adapted from @types/node@26.6.11
 * Copyright (c) Microsoft Corporation.
 * Modifications Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 * See dist/node-LICENSE.txt and dist/node-docs-LICENSE.txt in the package.
 */
import { NodeJS } from "../_internal/scope.cjs";
import { StatefulTransform, SyncStatefulTransform } from "../stream/iter.cjs";
export interface BrotliOptions {
        chunkSize?: number | undefined;
        params?: { [key: number]: number | boolean } | undefined;
        dictionary?: NodeJS.ArrayBufferView | undefined;
    }
export interface ZlibOptions {
        chunkSize?: number | undefined;
        windowBits?: number | undefined;
        dictionary?: NodeJS.ArrayBufferView | undefined;
    }
export interface ZlibCompressionOptions extends ZlibOptions {
        level?: number | undefined;
        memLevel?: number | undefined;
        strategy?: number | undefined;
    }
export interface ZstdOptions {
        chunkSize?: number | undefined;
        params?: { [key: number]: number | boolean } | undefined;
        dictionary?: NodeJS.ArrayBufferView | undefined;
    }
export interface ZstdCompressionOptions extends ZstdOptions {
        pledgedSrcSize?: number | undefined;
    }
/**
     * Create a Brotli compression transform. Output is compatible with
     * `zlib.brotliDecompress()` and `decompressBrotli()`/`decompressBrotliSync()`.
     * @since v25.9.0
     * @returns A stateful transform.
     */
export declare function compressBrotli(options?: BrotliOptions): StatefulTransform;
/**
     * Create a Brotli compression transform. Output is compatible with
     * `zlib.brotliDecompress()` and `decompressBrotli()`/`decompressBrotliSync()`.
     * @since v25.9.0
     * @returns A stateful transform.
     */
export declare function compressBrotliSync(options?: BrotliOptions): SyncStatefulTransform;
/**
     * Create a deflate compression transform. Output is compatible with
     * `zlib.inflate()` and `decompressDeflate()`/`decompressDeflateSync()`.
     * @since v25.9.0
     * @returns A stateful transform.
     */
export declare function compressDeflate(options?: ZlibCompressionOptions): StatefulTransform;
/**
     * Create a deflate compression transform. Output is compatible with
     * `zlib.inflate()` and `decompressDeflate()`/`decompressDeflateSync()`.
     * @since v25.9.0
     * @returns A stateful transform.
     */
export declare function compressDeflateSync(options?: ZlibCompressionOptions): SyncStatefulTransform;
/**
     * Create a gzip compression transform. Output is compatible with `zlib.gunzip()`
     * and `decompressGzip()`/`decompressGzipSync()`.
     * @returns A stateful transform.
     */
export declare function compressGzip(options?: ZlibCompressionOptions): StatefulTransform;
/**
     * Create a gzip compression transform. Output is compatible with `zlib.gunzip()`
     * and `decompressGzip()`/`decompressGzipSync()`.
     * @returns A stateful transform.
     */
export declare function compressGzipSync(options?: ZlibCompressionOptions): SyncStatefulTransform;
/**
     * Create a Zstandard compression transform. Output is compatible with
     * `zlib.zstdDecompress()` and `decompressZstd()`/`decompressZstdSync()`.
     * @since v25.9.0
     * @returns A stateful transform.
     */
export declare function compressZstd(options?: ZstdCompressionOptions): StatefulTransform;
/**
     * Create a Zstandard compression transform. Output is compatible with
     * `zlib.zstdDecompress()` and `decompressZstd()`/`decompressZstdSync()`.
     * @since v25.9.0
     * @returns A stateful transform.
     */
export declare function compressZstdSync(options?: ZstdCompressionOptions): SyncStatefulTransform;
/**
     * Create a Brotli decompression transform.
     * @since v25.9.0
     * @returns A stateful transform.
     */
export declare function decompressBrotli(options?: BrotliOptions): StatefulTransform;
/**
     * Create a Brotli decompression transform.
     * @since v25.9.0
     * @returns A stateful transform.
     */
export declare function decompressBrotliSync(options?: BrotliOptions): SyncStatefulTransform;
/**
     * Create a deflate decompression transform.
     * @since v25.9.0
     * @returns A stateful transform.
     */
export declare function decompressDeflate(options?: ZlibOptions): StatefulTransform;
/**
     * Create a deflate decompression transform.
     * @since v25.9.0
     * @returns A stateful transform.
     */
export declare function decompressDeflateSync(options?: ZlibOptions): SyncStatefulTransform;
/**
     * Create a gzip decompression transform.
     * @since v25.9.0
     * @returns A stateful transform.
     */
export declare function decompressGzip(options?: ZlibOptions): StatefulTransform;
/**
     * Create a gzip decompression transform.
     * @since v25.9.0
     * @returns A stateful transform.
     */
export declare function decompressGzipSync(options?: ZlibOptions): SyncStatefulTransform;
/**
     * Create a Zstandard decompression transform.
     * @since v25.9.0
     * @returns A stateful transform.
     */
export declare function decompressZstd(options?: ZstdOptions): StatefulTransform;
/**
     * Create a Zstandard decompression transform.
     * @since v25.9.0
     * @returns A stateful transform.
     */
export declare function decompressZstdSync(options?: ZstdOptions): SyncStatefulTransform;
