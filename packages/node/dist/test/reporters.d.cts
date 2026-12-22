/**
 * @license
 * Adapted from @types/node@26.6.11
 * Copyright (c) Microsoft Corporation.
 * Modifications Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 * See dist/node-LICENSE.txt and dist/node-docs-LICENSE.txt in the package.
 */
import { NodeJS } from "../_internal/scope.cjs";
import { Transform, TransformOptions } from "../stream.cjs";
import { EventData } from "../test.cjs";
type TestEvent =
        | { type: "test:coverage"; data: EventData.TestCoverage }
        | { type: "test:complete"; data: EventData.TestComplete }
        | { type: "test:dequeue"; data: EventData.TestDequeue }
        | { type: "test:diagnostic"; data: EventData.TestDiagnostic }
        | { type: "test:enqueue"; data: EventData.TestEnqueue }
        | { type: "test:fail"; data: EventData.TestFail }
        | { type: "test:interrupted"; data: EventData.TestInterrupted }
        | { type: "test:log"; data: EventData.TestLog }
        | { type: "test:pass"; data: EventData.TestPass }
        | { type: "test:plan"; data: EventData.TestPlan }
        | { type: "test:start"; data: EventData.TestStart }
        | { type: "test:stderr"; data: EventData.TestStderr }
        | { type: "test:stdout"; data: EventData.TestStdout }
        | { type: "test:summary"; data: EventData.TestSummary }
        | { type: "test:watch:drained"; data: undefined }
        | { type: "test:watch:restarted"; data: undefined };
interface ReporterConstructorWrapper<T extends new(...args: any[]) => Transform> {
        new(...args: ConstructorParameters<T>): InstanceType<T>;
        (...args: ConstructorParameters<T>): InstanceType<T>;
    }
/**
     * The `dot` reporter outputs the test results in a compact format,
     * where each passing test is represented by a `.`,
     * and each failing test is represented by a `X`.
     * @since v20.0.0
     */
declare function dot(source: AsyncIterable<TestEvent>): NodeJS.AsyncIterator<string>;
/**
     * The `tap` reporter outputs the test results in the [TAP](https://testanything.org/) format.
     * @since v20.0.0
     */
declare function tap(source: AsyncIterable<TestEvent>): NodeJS.AsyncIterator<string>;
declare class SpecReporter extends Transform {
        constructor();
    }
/**
     * The `spec` reporter outputs the test results in a human-readable format.
     * @since v20.0.0
     */
declare const spec: ReporterConstructorWrapper<typeof SpecReporter>;
/**
     * The `junit` reporter outputs test results in a jUnit XML format.
     * @since v21.0.0
     */
declare function junit(source: AsyncIterable<TestEvent>): NodeJS.AsyncIterator<string>;
declare class LcovReporter extends Transform {
        constructor(options?: Omit<TransformOptions, "writableObjectMode">);
    }
/**
     * The `lcov` reporter outputs test coverage when used with the
     * [`--experimental-test-coverage`](https://nodejs.org/docs/latest-v26.x/api/cli.html#--experimental-test-coverage) flag.
     * @since v22.0.0
     */
declare const lcov: ReporterConstructorWrapper<typeof LcovReporter>;
export { dot, junit, lcov, spec, tap, TestEvent };
