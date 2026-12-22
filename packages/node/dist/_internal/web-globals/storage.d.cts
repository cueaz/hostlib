/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */
// Adapted by hostlib from @types/node@26.6.11. See the accompanying upstream license.
import * as globalThis from "../scope.cjs";
import { localStorage, sessionStorage } from "../scope.cjs";
export {};
type _Storage = typeof globalThis extends { onabort: any } ? {} : Storage;
interface Storage {
    readonly length: number;
    clear(): void;
    getItem(key: string): string | null;
    key(index: number): string | null;
    removeItem(key: string): void;
    setItem(key: string, value: string): void;
    [key: string]: any;
}
declare module "../scope.cjs" {
    interface Storage extends _Storage {}
    var Storage: typeof globalThis extends { onabort: any; Storage: infer T } ? T : {
        prototype: Storage;
        new(): Storage;
    };

    var localStorage: Storage;
    var sessionStorage: Storage;
}
