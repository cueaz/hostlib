/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */
// Adapted by hostlib from @types/node@26.6.11. See the accompanying upstream license.
import * as globalThis from "../scope.cjs";
import { navigator } from "../scope.cjs";
export {};
import { LockManager } from "../../worker_threads.cjs";
type _Navigator = typeof globalThis extends { onabort: any } ? {} : Navigator;
interface Navigator {
    readonly hardwareConcurrency: number;
    readonly language: string;
    readonly languages: readonly string[];
    readonly locks: LockManager;
    readonly platform: string;
    readonly userAgent: string;
}
declare module "../scope.cjs" {
    interface Navigator extends _Navigator {}
    var Navigator: typeof globalThis extends { onabort: any; Navigator: infer T } ? T : {
        prototype: Navigator;
        new(): Navigator;
    };

    // Needs conditional inference for lib.dom and lib.webworker compatibility
    var navigator: typeof globalThis extends { onmessage: any; navigator: infer T } ? T : Navigator;
}
