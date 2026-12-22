/**
 * @license
 * Adapted from @types/node@26.6.11
 * Copyright (c) Microsoft Corporation.
 * Modifications Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 * See dist/node-LICENSE.txt and dist/node-docs-LICENSE.txt in the package.
 */
import * as globalThis from "../scope.cjs";
import { Blob, BlobPropertyBag, File, FilePropertyBag, atob, btoa } from "../scope.cjs";
export {};
import * as buffer from "../../buffer.cjs";
type _Blob = typeof globalThis extends { onmessage: any } ? {} : buffer.Blob;
type _BlobPropertyBag = typeof globalThis extends { onmessage: any } ? {} : buffer.BlobPropertyBag;
type _File = typeof globalThis extends { onmessage: any } ? {} : buffer.File;
type _FilePropertyBag = typeof globalThis extends { onmessage: any } ? {} : buffer.FilePropertyBag;
declare module "../scope.cjs" {
    interface Blob extends _Blob {}
    var Blob: typeof globalThis extends { onmessage: any; Blob: infer T } ? T : typeof buffer.Blob;

    interface BlobPropertyBag extends _BlobPropertyBag {}

    interface File extends _File {}
    var File: typeof globalThis extends { onmessage: any; File: infer T } ? T : typeof buffer.File;

    interface FilePropertyBag extends _FilePropertyBag {}

    function atob(data: string): string;
    function btoa(data: string): string;
}
