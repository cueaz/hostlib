/// <reference lib="esnext.float16" />
// Adapted by hostlib from @types/node@26.6.11. See node-LICENSE.txt.
import type { Buffer, BufferEncoding, BufferView, NonSharedBuffer } from '../buffer.js';

/** Reads a path, Buffer or file URL. Open handles and abort signals are excluded. */
declare function readFile<T extends ArrayBufferView>(
    path: PathLike,
    options: ReadFileOptionsWithBuffer<T>,
): Promise<BufferView<T>>;

/** Reads a path, Buffer or file URL. Open handles and abort signals are excluded. */
declare function readFile(
    path: PathLike,
    options?: ReadFileOptionsWithBufferEncoding | null,
): Promise<NonSharedBuffer>;

/** Reads a path, Buffer or file URL. Open handles and abort signals are excluded. */
declare function readFile(
    path: PathLike,
    options: ReadFileOptionsWithStringEncoding | BufferEncoding,
): Promise<string>;

/** Reads a path, Buffer or file URL. Open handles and abort signals are excluded. */
declare function readFile(
    path: PathLike,
    options: ReadFileOptions | BufferEncoding | null,
): Promise<string | NonSharedBuffer>;

type ArrayBufferView<TArrayBuffer extends ArrayBufferLike = ArrayBufferLike> =
    | TypedArray<TArrayBuffer>
    | DataView<TArrayBuffer>;

/**
 * Valid types for path values in "fs".
 */
type PathLike = string | Buffer | URL;

interface ReadFileOptionsWithBuffer<T extends ArrayBufferView> extends ReadFileOptionsWithBufferEncoding {
    buffer: T | ((size: number) => T);
}

interface ReadFileOptionsWithBufferEncoding extends ReadFileOptions {
    encoding?: null | undefined;
}

interface ReadFileOptionsWithStringEncoding extends ReadFileOptions {
    encoding: BufferEncoding;
}

interface ReadFileOptions extends Abortable {
    encoding?: BufferEncoding | null | undefined;
    flag?: OpenMode | undefined;
}

type TypedArray<TArrayBuffer extends ArrayBufferLike = ArrayBufferLike> =
    | Uint8Array<TArrayBuffer>
    | Uint8ClampedArray<TArrayBuffer>
    | Uint16Array<TArrayBuffer>
    | Uint32Array<TArrayBuffer>
    | Int8Array<TArrayBuffer>
    | Int16Array<TArrayBuffer>
    | Int32Array<TArrayBuffer>
    | BigUint64Array<TArrayBuffer>
    | BigInt64Array<TArrayBuffer>
    | Float16Array<TArrayBuffer>
    | Float32Array<TArrayBuffer>
    | Float64Array<TArrayBuffer>;

interface URL {
    hash: string;
    host: string;
    hostname: string;
    href: string;
    readonly origin: string;
    password: string;
    pathname: string;
    port: string;
    protocol: string;
    search: string;
    readonly searchParams: URLSearchParams;
    username: string;
    toJSON(): string;
    toString(): string;
}

interface Abortable {
    signal?: undefined;
}

type OpenMode = number | string;

interface URLSearchParams {
    readonly size: number;
    append(name: string, value: string): void;
    delete(name: string, value?: string): void;
    get(name: string): string | null;
    getAll(name: string): string[];
    has(name: string, value?: string): boolean;
    set(name: string, value: string): void;
    sort(): void;
    forEach(callbackfn: (value: string, key: string, parent: URLSearchParams) => void, thisArg?: any): void;
    [Symbol.iterator](): URLSearchParamsIterator<[string, string]>;
    entries(): URLSearchParamsIterator<[string, string]>;
    keys(): URLSearchParamsIterator<string>;
    values(): URLSearchParamsIterator<string>;
    toString(): string;
}

interface URLSearchParamsIterator<T> extends Iterator<T, BuiltinIteratorReturn, unknown> {
    [Symbol.iterator](): URLSearchParamsIterator<T>;
}

/** An iterable iterator returned by the Node.js API. */
interface Iterator<T, TReturn = undefined, TNext = any> extends IteratorObject<T, TReturn, TNext> {
    [Symbol.iterator](): Iterator<T, TReturn, TNext>;
}

export { readFile };
