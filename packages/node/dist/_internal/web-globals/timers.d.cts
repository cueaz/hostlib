/**
 * @license
 * Adapted from @types/node@26.6.11
 * Copyright (c) Microsoft Corporation.
 * Modifications Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 * See dist/node-LICENSE.txt and dist/node-docs-LICENSE.txt in the package.
 */
import { NodeJS, clearImmediate, clearInterval, clearTimeout, queueMicrotask, setImmediate, setInterval, setTimeout } from "../scope.cjs";
export {};
import * as promises from "../../timers/promises.cjs";
type MakeVoidParameterOptional<TArgs extends any[]> = [void] extends TArgs ? Partial<TArgs> : TArgs;
declare module "../scope.cjs" {
    function setImmediate<TArgs extends any[]>(
        callback: (...args: TArgs) => void,
        ...args: MakeVoidParameterOptional<TArgs>
    ): NodeJS.Immediate;
    namespace setImmediate {
        import __promisify__ = promises.setImmediate;
        export { __promisify__ };
    }

    function setInterval<TArgs extends any[]>(
        callback: (...args: TArgs) => void,
        delay?: number,
        ...args: MakeVoidParameterOptional<TArgs>
    ): NodeJS.Timeout;

    function setTimeout<TArgs extends any[]>(
        callback: (...args: TArgs) => void,
        delay?: number,
        ...args: MakeVoidParameterOptional<TArgs>
    ): NodeJS.Timeout;
    namespace setTimeout {
        import __promisify__ = promises.setTimeout;
        export { __promisify__ };
    }

    function clearImmediate(immediate: NodeJS.Immediate | undefined): void;

    function clearInterval(timeout: NodeJS.Timeout | string | number | undefined): void;

    function clearTimeout(timeout: NodeJS.Timeout | string | number | undefined): void;

    function queueMicrotask(callback: () => void): void;
}
