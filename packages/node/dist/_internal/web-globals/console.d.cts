/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */
// Adapted by hostlib from @types/node@26.6.11. See the accompanying upstream license.
import { Console } from "../scope.cjs";
export {};
import * as console from "../../console.cjs";
declare module "../scope.cjs" {
    interface Console extends console.Console {}

    var console: Console;
}
