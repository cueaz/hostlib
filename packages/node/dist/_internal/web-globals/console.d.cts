/**
 * @license
 * Adapted from @types/node@26.6.11
 * Copyright (c) Microsoft Corporation.
 * Modifications Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 * See dist/node-LICENSE.txt and dist/node-docs-LICENSE.txt in the package.
 */
import { Console } from "../scope.cjs";
export {};
import * as console from "../../console.cjs";
declare module "../scope.cjs" {
    interface Console extends console.Console {}

    var console: Console;
}
