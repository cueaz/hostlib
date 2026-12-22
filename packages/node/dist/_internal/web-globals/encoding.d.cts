/**
 * @license
 * Adapted from @types/node@26.6.11
 * Copyright (c) Microsoft Corporation.
 * Modifications Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 * See dist/node-LICENSE.txt and dist/node-docs-LICENSE.txt in the package.
 */
import * as globalThis from "../scope.cjs";
import { TextDecoder, TextEncoder } from "../scope.cjs";
export {};
import * as util from "../../util.cjs";
type _TextDecoder = typeof globalThis extends { onmessage: any } ? {} : util.TextDecoder;
type _TextEncoder = typeof globalThis extends { onmessage: any } ? {} : util.TextEncoder;
declare module "../scope.cjs" {
    interface TextDecoder extends _TextDecoder {}
    var TextDecoder: typeof globalThis extends { onmessage: any; TextDecoder: infer T } ? T : typeof util.TextDecoder;

    interface TextEncoder extends _TextEncoder {}
    var TextEncoder: typeof globalThis extends { onmessage: any; TextEncoder: infer T } ? T : typeof util.TextEncoder;
}
