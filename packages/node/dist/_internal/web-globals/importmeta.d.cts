/**
 * @license
 * Adapted by hostlib from @types/node@26.6.12
 * Copyright (c) Microsoft Corporation.
 * SPDX-License-Identifier: MIT
 * See dist/LICENSES/node.txt and dist/LICENSES/node-docs.txt in the package.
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
