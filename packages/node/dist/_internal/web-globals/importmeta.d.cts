/**
 * @license
 * Adapted from @types/node@26.6.11
 * Copyright (c) Microsoft Corporation.
 * Modifications Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 * See dist/node-LICENSE.txt and dist/node-docs-LICENSE.txt in the package.
 */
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
