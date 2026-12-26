/**
 * @license
 * Adapted by hostlib from @types/node@26.6.12
 * Copyright (c) Microsoft Corporation.
 * SPDX-License-Identifier: MIT
 * See dist/LICENSES/node.txt and dist/LICENSES/node-docs.txt in the package.
 */
import { Console } from "../scope.cjs";
export {};
import * as console from "../../console.cjs";
declare module "../scope.cjs" {
    interface Console extends console.Console {}

    var console: Console;
}
