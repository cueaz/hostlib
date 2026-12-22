/**
 * @license
 * Adapted from @types/node@26.6.11
 * Copyright (c) Microsoft Corporation.
 * Modifications Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 * See dist/node-LICENSE.txt and dist/node-docs-LICENSE.txt in the package.
 */
import {
        Assert,
        AssertionError,
        AssertionErrorOptions,
        AssertMessageFunction,
        AssertOptions,
        AssertPredicate,
        AssertStrict,
        deepStrictEqual,
        doesNotMatch,
        doesNotReject,
        doesNotThrow,
        fail,
        ifError,
        match,
        notDeepStrictEqual,
        notStrictEqual,
        ok,
        partialDeepStrictEqual,
        rejects,
        strictEqual,
        throws,
    } from "../assert.cjs";
declare function strict(
        value: unknown,
        message?: string | Error | AssertMessageFunction,
    ): asserts value;
declare function strict(
        value: unknown,
        message: string,
        ...args: unknown[]
    ): asserts value;
declare namespace strict {
        export {
            Assert,
            AssertionError,
            AssertionErrorOptions,
            AssertOptions,
            AssertPredicate,
            AssertStrict,
            deepStrictEqual,
            deepStrictEqual as deepEqual,
            doesNotMatch,
            doesNotReject,
            doesNotThrow,
            fail,
            ifError,
            match,
            notDeepStrictEqual,
            notDeepStrictEqual as notDeepEqual,
            notStrictEqual,
            notStrictEqual as notEqual,
            ok,
            partialDeepStrictEqual,
            rejects,
            strict,
            strictEqual,
            strictEqual as equal,
            throws,
        };
    }
export = strict;
