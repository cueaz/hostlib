/**
 * @license
 * Adapted from @types/node@24.19.5
 * Copyright (c) Microsoft Corporation.
 * Modifications Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 * See node-LICENSE.txt and node-docs-LICENSE.txt in the package.
 */
import { NodeJS } from "./_internal/scope.cjs";
import { NonSharedBuffer } from "./buffer.cjs";
import * as stream from "./stream.cjs";
export interface ZlibOptions {
        /**
         * @default constants.Z_NO_FLUSH
         */
        flush?: number | undefined;
        /**
         * @default constants.Z_FINISH
         */
        finishFlush?: number | undefined;
        /**
         * @default 16*1024
         */
        chunkSize?: number | undefined;
        windowBits?: number | undefined;
        /** compression only */
        level?: number | undefined;
        /** compression only */
        memLevel?: number | undefined;
        /** compression only */
        strategy?: number | undefined;
        /** deflate/inflate only, empty dictionary by default */
        dictionary?: NodeJS.ArrayBufferView | ArrayBuffer | undefined;
        /**
         * If `true`, returns an object with `buffer` and `engine`.
         */
        info?: boolean | undefined;
        /**
         * Limits output size when using convenience methods.
         * @default buffer.kMaxLength
         */
        maxOutputLength?: number | undefined;
        /**
         * If `true`, decompression fails when
         * trailing input is detected after the end of the compressed stream. This
         * includes unreadable bytes and, when decompressing gzip, additional gzip
         * members following the first member. **Default:** `false`
         */
        rejectGarbageAfterEnd?: boolean | undefined;
    }
export interface BrotliOptions {
        /**
         * @default constants.BROTLI_OPERATION_PROCESS
         */
        flush?: number | undefined;
        /**
         * @default constants.BROTLI_OPERATION_FINISH
         */
        finishFlush?: number | undefined;
        /**
         * @default 16*1024
         */
        chunkSize?: number | undefined;
        params?:
            | {
                /**
                 * Each key is a `constants.BROTLI_*` constant.
                 */
                [key: number]: boolean | number;
            }
            | undefined;
        /**
         * Limits output size when using [convenience methods](https://nodejs.org/docs/latest-v24.x/api/zlib.html#convenience-methods).
         * @default buffer.kMaxLength
         */
        maxOutputLength?: number | undefined;
        /**
         * If `true`, returns an object with `buffer` and `engine`.
         */
        info?: boolean | undefined;
        /**
         * If `true`, decompression fails when
         * input remains after the first complete compressed stream. **Default:** `false`
         */
        rejectGarbageAfterEnd?: boolean | undefined;
    }
export interface ZstdOptions {
        /**
         * @default constants.ZSTD_e_continue
         */
        flush?: number | undefined;
        /**
         * @default constants.ZSTD_e_end
         */
        finishFlush?: number | undefined;
        /**
         * @default 16 * 1024
         */
        chunkSize?: number | undefined;
        /**
         * Key-value object containing indexed
         * [Zstd parameters](https://nodejs.org/docs/latest-v24.x/api/zlib.html#zstd-constants).
         */
        params?: { [key: number]: number | boolean } | undefined;
        /**
         * Expected total size of the uncompressed input. Must match the input size
         * when compression finishes. Only applicable to Zstd compressors.
         * @since v22.15.0
         */
        pledgedSrcSize?: number | undefined;
        /**
         * Limits output size when using
         * [convenience methods](https://nodejs.org/docs/latest-v24.x/api/zlib.html#convenience-methods).
         * @default buffer.kMaxLength
         */
        maxOutputLength?: number | undefined;
        /**
         * If `true`, returns an object with `buffer` and `engine`.
         */
        info?: boolean | undefined;
        /**
         * Optional dictionary used to improve compression efficiency when compressing or decompressing data that
         * shares common patterns with the dictionary.
         * @since v24.6.0
         */
        dictionary?: NodeJS.ArrayBufferView | undefined;
        /**
         * If `true`, decompression fails when
         * input remains after the first complete compressed stream. **Default:** `false`
         */
        rejectGarbageAfterEnd?: boolean | undefined;
    }
export interface Zlib {
        readonly bytesWritten: number;
        shell?: boolean | string | undefined;
        close(callback?: () => void): void;
        flush(kind?: number, callback?: () => void): void;
        flush(callback?: () => void): void;
    }
export interface ZlibParams {
        params(level: number, strategy: number, callback: () => void): void;
    }
export interface ZlibReset {
        reset(): void;
    }
/**
     * @since v10.16.0
     */
export declare class BrotliCompress extends stream.Transform {
        constructor(options?: BrotliOptions);
    }
export interface BrotliCompress extends stream.Transform, Zlib {}
/**
     * @since v10.16.0
     */
export declare class BrotliDecompress extends stream.Transform {
        constructor(options?: BrotliOptions);
    }
export interface BrotliDecompress extends stream.Transform, Zlib {}
/**
     * @since v0.5.8
     */
export declare class Gzip extends stream.Transform {
        constructor(options?: ZlibOptions);
    }
export interface Gzip extends stream.Transform, Zlib {}
/**
     * @since v0.5.8
     */
export declare class Gunzip extends stream.Transform {
        constructor(options?: ZlibOptions);
    }
export interface Gunzip extends stream.Transform, Zlib {}
/**
     * @since v0.5.8
     */
export declare class Deflate extends stream.Transform {
        constructor(options?: ZlibOptions);
    }
export interface Deflate extends stream.Transform, Zlib, ZlibReset, ZlibParams {}
/**
     * @since v0.5.8
     */
export declare class Inflate extends stream.Transform {
        constructor(options?: ZlibOptions);
    }
export interface Inflate extends stream.Transform, Zlib, ZlibReset {}
/**
     * @since v0.5.8
     */
export declare class DeflateRaw extends stream.Transform {
        constructor(options?: ZlibOptions);
    }
export interface DeflateRaw extends stream.Transform, Zlib, ZlibReset, ZlibParams {}
/**
     * @since v0.5.8
     */
export declare class InflateRaw extends stream.Transform {
        constructor(options?: ZlibOptions);
    }
export interface InflateRaw extends stream.Transform, Zlib, ZlibReset {}
/**
     * @since v0.5.8
     */
export declare class Unzip extends stream.Transform {
        constructor(options?: ZlibOptions);
    }
export interface Unzip extends stream.Transform, Zlib {}
/**
     * @since v22.15.0
     * @experimental
     */
export declare class ZstdCompress extends stream.Transform {
        constructor(options?: ZstdOptions);
    }
export interface ZstdCompress extends stream.Transform, Zlib {}
/**
     * @since v22.15.0
     * @experimental
     */
export declare class ZstdDecompress extends stream.Transform {
        constructor(options?: ZstdOptions);
    }
export interface ZstdDecompress extends stream.Transform, Zlib {}
/**
     * Computes a 32-bit [Cyclic Redundancy Check](https://en.wikipedia.org/wiki/Cyclic_redundancy_check) checksum of `data`.
     * If `value` is specified, it is used as the starting value of the checksum, otherwise, 0 is used as the starting value.
     * @param data When `data` is a string, it will be encoded as UTF-8 before being used for computation.
     * @param value An optional starting value. It must be a 32-bit unsigned integer. @default 0
     * @returns A 32-bit unsigned integer containing the checksum.
     * @since v22.2.0
     */
export declare function crc32(data: string | NodeJS.ArrayBufferView, value?: number): number;
/**
     * Creates and returns a new `BrotliCompress` object.
     * @since v11.7.0, v10.16.0
     */
export declare function createBrotliCompress(options?: BrotliOptions): BrotliCompress;
/**
     * Creates and returns a new `BrotliDecompress` object.
     * @since v11.7.0, v10.16.0
     */
export declare function createBrotliDecompress(options?: BrotliOptions): BrotliDecompress;
/**
     * Creates and returns a new `Gzip` object.
     * See `example`.
     * @since v0.5.8
     */
export declare function createGzip(options?: ZlibOptions): Gzip;
/**
     * Creates and returns a new `Gunzip` object.
     * @since v0.5.8
     */
export declare function createGunzip(options?: ZlibOptions): Gunzip;
/**
     * Creates and returns a new `Deflate` object.
     * @since v0.5.8
     */
export declare function createDeflate(options?: ZlibOptions): Deflate;
/**
     * Creates and returns a new `Inflate` object.
     * @since v0.5.8
     */
export declare function createInflate(options?: ZlibOptions): Inflate;
/**
     * Creates and returns a new `DeflateRaw` object.
     *
     * An upgrade of zlib from 1.2.8 to 1.2.11 changed behavior when `windowBits` is set to 8 for raw deflate streams. zlib would automatically set `windowBits` to 9 if was initially set to 8. Newer
     * versions of zlib will throw an exception,
     * so Node.js restored the original behavior of upgrading a value of 8 to 9,
     * since passing `windowBits = 9` to zlib actually results in a compressed stream
     * that effectively uses an 8-bit window only.
     * @since v0.5.8
     */
export declare function createDeflateRaw(options?: ZlibOptions): DeflateRaw;
/**
     * Creates and returns a new `InflateRaw` object.
     * @since v0.5.8
     */
export declare function createInflateRaw(options?: ZlibOptions): InflateRaw;
/**
     * Creates and returns a new `Unzip` object.
     * @since v0.5.8
     */
export declare function createUnzip(options?: ZlibOptions): Unzip;
/**
     * Creates and returns a new `ZstdCompress` object.
     * @since v22.15.0
     */
export declare function createZstdCompress(options?: ZstdOptions): ZstdCompress;
/**
     * Creates and returns a new `ZstdDecompress` object.
     * @since v22.15.0
     */
export declare function createZstdDecompress(options?: ZstdOptions): ZstdDecompress;
export type InputType = string | ArrayBuffer | NodeJS.ArrayBufferView;
export type CompressCallback = (error: Error | null, result: NonSharedBuffer) => void;
/**
     * @since v11.7.0, v10.16.0
     */
export declare function brotliCompress(buf: InputType, options: BrotliOptions, callback: CompressCallback): void;
export declare function brotliCompress(buf: InputType, callback: CompressCallback): void;
export declare namespace brotliCompress {
        function __promisify__(buffer: InputType, options?: BrotliOptions): Promise<NonSharedBuffer>;
    }
/**
     * Compress a chunk of data with `BrotliCompress`.
     * @since v11.7.0, v10.16.0
     */
export declare function brotliCompressSync(buf: InputType, options?: BrotliOptions): NonSharedBuffer;
/**
     * @since v11.7.0, v10.16.0
     */
export declare function brotliDecompress(buf: InputType, options: BrotliOptions, callback: CompressCallback): void;
export declare function brotliDecompress(buf: InputType, callback: CompressCallback): void;
export declare namespace brotliDecompress {
        function __promisify__(buffer: InputType, options?: BrotliOptions): Promise<NonSharedBuffer>;
    }
/**
     * Decompress a chunk of data with `BrotliDecompress`.
     * @since v11.7.0, v10.16.0
     */
export declare function brotliDecompressSync(buf: InputType, options?: BrotliOptions): NonSharedBuffer;
/**
     * @since v0.6.0
     */
export declare function deflate(buf: InputType, callback: CompressCallback): void;
export declare function deflate(buf: InputType, options: ZlibOptions, callback: CompressCallback): void;
export declare namespace deflate {
        function __promisify__(buffer: InputType, options?: ZlibOptions): Promise<NonSharedBuffer>;
    }
/**
     * Compress a chunk of data with `Deflate`.
     * @since v0.11.12
     */
export declare function deflateSync(buf: InputType, options?: ZlibOptions): NonSharedBuffer;
/**
     * @since v0.6.0
     */
export declare function deflateRaw(buf: InputType, callback: CompressCallback): void;
export declare function deflateRaw(buf: InputType, options: ZlibOptions, callback: CompressCallback): void;
export declare namespace deflateRaw {
        function __promisify__(buffer: InputType, options?: ZlibOptions): Promise<NonSharedBuffer>;
    }
/**
     * Compress a chunk of data with `DeflateRaw`.
     * @since v0.11.12
     */
export declare function deflateRawSync(buf: InputType, options?: ZlibOptions): NonSharedBuffer;
/**
     * @since v0.6.0
     */
export declare function gzip(buf: InputType, callback: CompressCallback): void;
export declare function gzip(buf: InputType, options: ZlibOptions, callback: CompressCallback): void;
export declare namespace gzip {
        function __promisify__(buffer: InputType, options?: ZlibOptions): Promise<NonSharedBuffer>;
    }
/**
     * Compress a chunk of data with `Gzip`.
     * @since v0.11.12
     */
export declare function gzipSync(buf: InputType, options?: ZlibOptions): NonSharedBuffer;
/**
     * @since v0.6.0
     */
export declare function gunzip(buf: InputType, callback: CompressCallback): void;
export declare function gunzip(buf: InputType, options: ZlibOptions, callback: CompressCallback): void;
export declare namespace gunzip {
        function __promisify__(buffer: InputType, options?: ZlibOptions): Promise<NonSharedBuffer>;
    }
/**
     * Decompress a chunk of data with `Gunzip`.
     * @since v0.11.12
     */
export declare function gunzipSync(buf: InputType, options?: ZlibOptions): NonSharedBuffer;
/**
     * @since v0.6.0
     */
export declare function inflate(buf: InputType, callback: CompressCallback): void;
export declare function inflate(buf: InputType, options: ZlibOptions, callback: CompressCallback): void;
export declare namespace inflate {
        function __promisify__(buffer: InputType, options?: ZlibOptions): Promise<NonSharedBuffer>;
    }
/**
     * Decompress a chunk of data with `Inflate`.
     * @since v0.11.12
     */
export declare function inflateSync(buf: InputType, options?: ZlibOptions): NonSharedBuffer;
/**
     * @since v0.6.0
     */
export declare function inflateRaw(buf: InputType, callback: CompressCallback): void;
export declare function inflateRaw(buf: InputType, options: ZlibOptions, callback: CompressCallback): void;
export declare namespace inflateRaw {
        function __promisify__(buffer: InputType, options?: ZlibOptions): Promise<NonSharedBuffer>;
    }
/**
     * Decompress a chunk of data with `InflateRaw`.
     * @since v0.11.12
     */
export declare function inflateRawSync(buf: InputType, options?: ZlibOptions): NonSharedBuffer;
/**
     * @since v0.6.0
     */
export declare function unzip(buf: InputType, callback: CompressCallback): void;
export declare function unzip(buf: InputType, options: ZlibOptions, callback: CompressCallback): void;
export declare namespace unzip {
        function __promisify__(buffer: InputType, options?: ZlibOptions): Promise<NonSharedBuffer>;
    }
/**
     * Decompress a chunk of data with `Unzip`.
     * @since v0.11.12
     */
export declare function unzipSync(buf: InputType, options?: ZlibOptions): NonSharedBuffer;
/**
     * @since v22.15.0
     * @experimental
     */
export declare function zstdCompress(buf: InputType, callback: CompressCallback): void;
export declare function zstdCompress(buf: InputType, options: ZstdOptions, callback: CompressCallback): void;
export declare namespace zstdCompress {
        function __promisify__(buffer: InputType, options?: ZstdOptions): Promise<NonSharedBuffer>;
    }
/**
     * Compress a chunk of data with `ZstdCompress`.
     * @since v22.15.0
     * @experimental
     */
export declare function zstdCompressSync(buf: InputType, options?: ZstdOptions): NonSharedBuffer;
/**
     * @since v22.15.0
     * @experimental
     */
export declare function zstdDecompress(buf: InputType, callback: CompressCallback): void;
export declare function zstdDecompress(buf: InputType, options: ZstdOptions, callback: CompressCallback): void;
export declare namespace zstdDecompress {
        function __promisify__(buffer: InputType, options?: ZstdOptions): Promise<NonSharedBuffer>;
    }
/**
     * Decompress a chunk of data with `ZstdDecompress`.
     * @since v22.15.0
     * @experimental
     */
export declare function zstdDecompressSync(buf: InputType, options?: ZstdOptions): NonSharedBuffer;
export declare namespace constants {
        const BROTLI_DECODE: number;
        const BROTLI_DECODER_ERROR_ALLOC_BLOCK_TYPE_TREES: number;
        const BROTLI_DECODER_ERROR_ALLOC_CONTEXT_MAP: number;
        const BROTLI_DECODER_ERROR_ALLOC_CONTEXT_MODES: number;
        const BROTLI_DECODER_ERROR_ALLOC_RING_BUFFER_1: number;
        const BROTLI_DECODER_ERROR_ALLOC_RING_BUFFER_2: number;
        const BROTLI_DECODER_ERROR_ALLOC_TREE_GROUPS: number;
        const BROTLI_DECODER_ERROR_DICTIONARY_NOT_SET: number;
        const BROTLI_DECODER_ERROR_FORMAT_BLOCK_LENGTH_1: number;
        const BROTLI_DECODER_ERROR_FORMAT_BLOCK_LENGTH_2: number;
        const BROTLI_DECODER_ERROR_FORMAT_CL_SPACE: number;
        const BROTLI_DECODER_ERROR_FORMAT_CONTEXT_MAP_REPEAT: number;
        const BROTLI_DECODER_ERROR_FORMAT_DICTIONARY: number;
        const BROTLI_DECODER_ERROR_FORMAT_DISTANCE: number;
        const BROTLI_DECODER_ERROR_FORMAT_EXUBERANT_META_NIBBLE: number;
        const BROTLI_DECODER_ERROR_FORMAT_EXUBERANT_NIBBLE: number;
        const BROTLI_DECODER_ERROR_FORMAT_HUFFMAN_SPACE: number;
        const BROTLI_DECODER_ERROR_FORMAT_PADDING_1: number;
        const BROTLI_DECODER_ERROR_FORMAT_PADDING_2: number;
        const BROTLI_DECODER_ERROR_FORMAT_RESERVED: number;
        const BROTLI_DECODER_ERROR_FORMAT_SIMPLE_HUFFMAN_ALPHABET: number;
        const BROTLI_DECODER_ERROR_FORMAT_SIMPLE_HUFFMAN_SAME: number;
        const BROTLI_DECODER_ERROR_FORMAT_TRANSFORM: number;
        const BROTLI_DECODER_ERROR_FORMAT_WINDOW_BITS: number;
        const BROTLI_DECODER_ERROR_INVALID_ARGUMENTS: number;
        const BROTLI_DECODER_ERROR_UNREACHABLE: number;
        const BROTLI_DECODER_NEEDS_MORE_INPUT: number;
        const BROTLI_DECODER_NEEDS_MORE_OUTPUT: number;
        const BROTLI_DECODER_NO_ERROR: number;
        const BROTLI_DECODER_PARAM_DISABLE_RING_BUFFER_REALLOCATION: number;
        const BROTLI_DECODER_PARAM_LARGE_WINDOW: number;
        const BROTLI_DECODER_RESULT_ERROR: number;
        const BROTLI_DECODER_RESULT_NEEDS_MORE_INPUT: number;
        const BROTLI_DECODER_RESULT_NEEDS_MORE_OUTPUT: number;
        const BROTLI_DECODER_RESULT_SUCCESS: number;
        const BROTLI_DECODER_SUCCESS: number;
        const BROTLI_DEFAULT_MODE: number;
        const BROTLI_DEFAULT_QUALITY: number;
        const BROTLI_DEFAULT_WINDOW: number;
        const BROTLI_ENCODE: number;
        const BROTLI_LARGE_MAX_WINDOW_BITS: number;
        const BROTLI_MAX_INPUT_BLOCK_BITS: number;
        const BROTLI_MAX_QUALITY: number;
        const BROTLI_MAX_WINDOW_BITS: number;
        const BROTLI_MIN_INPUT_BLOCK_BITS: number;
        const BROTLI_MIN_QUALITY: number;
        const BROTLI_MIN_WINDOW_BITS: number;
        const BROTLI_MODE_FONT: number;
        const BROTLI_MODE_GENERIC: number;
        const BROTLI_MODE_TEXT: number;
        const BROTLI_OPERATION_EMIT_METADATA: number;
        const BROTLI_OPERATION_FINISH: number;
        const BROTLI_OPERATION_FLUSH: number;
        const BROTLI_OPERATION_PROCESS: number;
        const BROTLI_PARAM_DISABLE_LITERAL_CONTEXT_MODELING: number;
        const BROTLI_PARAM_LARGE_WINDOW: number;
        const BROTLI_PARAM_LGBLOCK: number;
        const BROTLI_PARAM_LGWIN: number;
        const BROTLI_PARAM_MODE: number;
        const BROTLI_PARAM_NDIRECT: number;
        const BROTLI_PARAM_NPOSTFIX: number;
        const BROTLI_PARAM_QUALITY: number;
        const BROTLI_PARAM_SIZE_HINT: number;
        const DEFLATE: number;
        const DEFLATERAW: number;
        const GUNZIP: number;
        const GZIP: number;
        const INFLATE: number;
        const INFLATERAW: number;
        const UNZIP: number;
        const ZLIB_VERNUM: number;
        const ZSTD_CLEVEL_DEFAULT: number;
        const ZSTD_COMPRESS: number;
        const ZSTD_DECOMPRESS: number;
        const ZSTD_btlazy2: number;
        const ZSTD_btopt: number;
        const ZSTD_btultra: number;
        const ZSTD_btultra2: number;
        const ZSTD_c_chainLog: number;
        const ZSTD_c_checksumFlag: number;
        const ZSTD_c_compressionLevel: number;
        const ZSTD_c_contentSizeFlag: number;
        const ZSTD_c_dictIDFlag: number;
        const ZSTD_c_enableLongDistanceMatching: number;
        const ZSTD_c_hashLog: number;
        const ZSTD_c_jobSize: number;
        const ZSTD_c_ldmBucketSizeLog: number;
        const ZSTD_c_ldmHashLog: number;
        const ZSTD_c_ldmHashRateLog: number;
        const ZSTD_c_ldmMinMatch: number;
        const ZSTD_c_minMatch: number;
        const ZSTD_c_nbWorkers: number;
        const ZSTD_c_overlapLog: number;
        const ZSTD_c_searchLog: number;
        const ZSTD_c_strategy: number;
        const ZSTD_c_targetLength: number;
        const ZSTD_c_windowLog: number;
        const ZSTD_d_windowLogMax: number;
        const ZSTD_dfast: number;
        const ZSTD_e_continue: number;
        const ZSTD_e_end: number;
        const ZSTD_e_flush: number;
        const ZSTD_error_GENERIC: number;
        const ZSTD_error_checksum_wrong: number;
        const ZSTD_error_corruption_detected: number;
        const ZSTD_error_dictionaryCreation_failed: number;
        const ZSTD_error_dictionary_corrupted: number;
        const ZSTD_error_dictionary_wrong: number;
        const ZSTD_error_dstBuffer_null: number;
        const ZSTD_error_dstSize_tooSmall: number;
        const ZSTD_error_frameParameter_unsupported: number;
        const ZSTD_error_frameParameter_windowTooLarge: number;
        const ZSTD_error_init_missing: number;
        const ZSTD_error_literals_headerWrong: number;
        const ZSTD_error_maxSymbolValue_tooLarge: number;
        const ZSTD_error_maxSymbolValue_tooSmall: number;
        const ZSTD_error_memory_allocation: number;
        const ZSTD_error_noForwardProgress_destFull: number;
        const ZSTD_error_noForwardProgress_inputEmpty: number;
        const ZSTD_error_no_error: number;
        const ZSTD_error_parameter_combination_unsupported: number;
        const ZSTD_error_parameter_outOfBound: number;
        const ZSTD_error_parameter_unsupported: number;
        const ZSTD_error_prefix_unknown: number;
        const ZSTD_error_srcSize_wrong: number;
        const ZSTD_error_stabilityCondition_notRespected: number;
        const ZSTD_error_stage_wrong: number;
        const ZSTD_error_tableLog_tooLarge: number;
        const ZSTD_error_version_unsupported: number;
        const ZSTD_error_workSpace_tooSmall: number;
        const ZSTD_fast: number;
        const ZSTD_greedy: number;
        const ZSTD_lazy: number;
        const ZSTD_lazy2: number;
        const Z_BEST_COMPRESSION: number;
        const Z_BEST_SPEED: number;
        const Z_BLOCK: number;
        const Z_BUF_ERROR: number;
        const Z_DATA_ERROR: number;
        const Z_DEFAULT_CHUNK: number;
        const Z_DEFAULT_COMPRESSION: number;
        const Z_DEFAULT_LEVEL: number;
        const Z_DEFAULT_MEMLEVEL: number;
        const Z_DEFAULT_STRATEGY: number;
        const Z_DEFAULT_WINDOWBITS: number;
        const Z_ERRNO: number;
        const Z_FILTERED: number;
        const Z_FINISH: number;
        const Z_FIXED: number;
        const Z_FULL_FLUSH: number;
        const Z_HUFFMAN_ONLY: number;
        const Z_MAX_CHUNK: number;
        const Z_MAX_LEVEL: number;
        const Z_MAX_MEMLEVEL: number;
        const Z_MAX_WINDOWBITS: number;
        const Z_MEM_ERROR: number;
        const Z_MIN_CHUNK: number;
        const Z_MIN_LEVEL: number;
        const Z_MIN_MEMLEVEL: number;
        const Z_MIN_WINDOWBITS: number;
        const Z_NEED_DICT: number;
        const Z_NO_COMPRESSION: number;
        const Z_NO_FLUSH: number;
        const Z_OK: number;
        const Z_PARTIAL_FLUSH: number;
        const Z_RLE: number;
        const Z_STREAM_END: number;
        const Z_STREAM_ERROR: number;
        const Z_SYNC_FLUSH: number;
        const Z_VERSION_ERROR: number;
    }
export declare const Z_NO_FLUSH: number;
/** @deprecated Use `constants.Z_PARTIAL_FLUSH` */
export declare const Z_PARTIAL_FLUSH: number;
/** @deprecated Use `constants.Z_SYNC_FLUSH` */
export declare const Z_SYNC_FLUSH: number;
/** @deprecated Use `constants.Z_FULL_FLUSH` */
export declare const Z_FULL_FLUSH: number;
/** @deprecated Use `constants.Z_FINISH` */
export declare const Z_FINISH: number;
/** @deprecated Use `constants.Z_BLOCK` */
export declare const Z_BLOCK: number;
export declare const Z_OK: number;
/** @deprecated Use `constants.Z_STREAM_END` */
export declare const Z_STREAM_END: number;
/** @deprecated Use `constants.Z_NEED_DICT` */
export declare const Z_NEED_DICT: number;
/** @deprecated Use `constants.Z_ERRNO` */
export declare const Z_ERRNO: number;
/** @deprecated Use `constants.Z_STREAM_ERROR` */
export declare const Z_STREAM_ERROR: number;
/** @deprecated Use `constants.Z_DATA_ERROR` */
export declare const Z_DATA_ERROR: number;
/** @deprecated Use `constants.Z_MEM_ERROR` */
export declare const Z_MEM_ERROR: number;
/** @deprecated Use `constants.Z_BUF_ERROR` */
export declare const Z_BUF_ERROR: number;
/** @deprecated Use `constants.Z_VERSION_ERROR` */
export declare const Z_VERSION_ERROR: number;
export declare const Z_NO_COMPRESSION: number;
/** @deprecated Use `constants.Z_BEST_SPEED` */
export declare const Z_BEST_SPEED: number;
/** @deprecated Use `constants.Z_BEST_COMPRESSION` */
export declare const Z_BEST_COMPRESSION: number;
/** @deprecated Use `constants.Z_DEFAULT_COMPRESSION` */
export declare const Z_DEFAULT_COMPRESSION: number;
export declare const Z_FILTERED: number;
/** @deprecated Use `constants.Z_HUFFMAN_ONLY` */
export declare const Z_HUFFMAN_ONLY: number;
/** @deprecated Use `constants.Z_RLE` */
export declare const Z_RLE: number;
/** @deprecated Use `constants.Z_FIXED` */
export declare const Z_FIXED: number;
/** @deprecated Use `constants.Z_DEFAULT_STRATEGY` */
export declare const Z_DEFAULT_STRATEGY: number;
/** @deprecated */
export declare const Z_BINARY: number;
/** @deprecated */
export declare const Z_TEXT: number;
/** @deprecated */
export declare const Z_ASCII: number;
/** @deprecated  */
export declare const Z_UNKNOWN: number;
/** @deprecated */
export declare const Z_DEFLATED: number;
