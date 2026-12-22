/**
 * @license
 * Adapted from @types/node@26.6.11
 * Copyright (c) Microsoft Corporation.
 * Modifications Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 * See dist/node-LICENSE.txt and dist/node-docs-LICENSE.txt in the package.
 */
import * as globalThis from "../scope.cjs";
import { URL, URLPattern, URLPatternInit, URLPatternResult, URLSearchParams } from "../scope.cjs";
export {};
import * as url from "../../url.cjs";
declare module "../scope.cjs" {
    interface URL extends url.URL {}
    var URL: typeof globalThis extends { onmessage: any; URL: infer T } ? T : typeof url.URL;

    interface URLPattern extends url.URLPattern {}
    var URLPattern: typeof globalThis extends {
        onmessage: any;
        scheduler: any; // Must be a var introduced at the same time as URLPattern.
        URLPattern: infer T;
    } ? T
        : typeof url.URLPattern;

    interface URLPatternInit extends url.URLPatternInit {}

    interface URLPatternResult extends url.URLPatternResult {}

    interface URLSearchParams extends url.URLSearchParams {}
    var URLSearchParams: typeof globalThis extends { onmessage: any; URLSearchParams: infer T } ? T
        : typeof url.URLSearchParams;
}
