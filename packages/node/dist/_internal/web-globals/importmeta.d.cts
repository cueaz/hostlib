/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */
// Adapted by hostlib from @types/node@26.6.11. See the accompanying upstream license.
import { ImportMeta } from "../scope.cjs";
export {};
import { URL } from "../../url.cjs";
declare module "../scope.cjs" {
    interface ImportMeta {
        dirname: string;
        filename: string;
        main: boolean;
        url: string;
        resolve(specifier: string, parent?: string | URL): string;
    }
}
