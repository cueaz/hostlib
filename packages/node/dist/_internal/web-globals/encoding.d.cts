/**
 * @license
 * Adapted by hostlib from @types/node@26.6.12
 * Copyright (c) Microsoft Corporation.
 * SPDX-License-Identifier: MIT
 * See dist/LICENSES/node.txt and dist/LICENSES/node-docs.txt in the package.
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
