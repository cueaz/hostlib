/**
 * @license
 * Adapted from @types/node@26.6.11
 * Copyright (c) Microsoft Corporation.
 * Modifications Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 * See dist/node-LICENSE.txt and dist/node-docs-LICENSE.txt in the package.
 */
import * as globalThis from "../scope.cjs";
import { AddEventListenerOptions, Event, EventListener, EventListenerObject, EventListenerOptions, EventTarget } from "../scope.cjs";
export {};
import { InternalEventTargetEventProperties } from "../../events.cjs";
type _AbortController = typeof globalThis extends { onmessage: any } ? {} : AbortController;
interface AbortController {
    readonly signal: AbortSignal;
    abort(reason?: any): void;
}
interface AbortSignalEventMap {
    "abort": Event;
}
type _AbortSignal = typeof globalThis extends { onmessage: any } ? {} : AbortSignal;
interface AbortSignal extends EventTarget, InternalEventTargetEventProperties<AbortSignalEventMap> {
    readonly aborted: boolean;
    readonly reason: any;
    throwIfAborted(): void;
    addEventListener<K extends keyof AbortSignalEventMap>(
        type: K,
        listener: (ev: AbortSignalEventMap[K]) => void,
        options?: AddEventListenerOptions | boolean,
    ): void;
    addEventListener(
        type: string,
        listener: EventListener | EventListenerObject,
        options?: AddEventListenerOptions | boolean,
    ): void;
    removeEventListener<K extends keyof AbortSignalEventMap>(
        type: K,
        listener: (ev: AbortSignalEventMap[K]) => void,
        options?: EventListenerOptions | boolean,
    ): void;
    removeEventListener(
        type: string,
        listener: EventListener | EventListenerObject,
        options?: EventListenerOptions | boolean,
    ): void;
}
declare module "../scope.cjs" {
    interface AbortController extends _AbortController {}
    var AbortController: typeof globalThis extends { onmessage: any; AbortController: infer T } ? T
        : {
            prototype: AbortController;
            new(): AbortController;
        };

    interface AbortSignal extends _AbortSignal {}
    var AbortSignal: typeof globalThis extends { onmessage: any; AbortSignal: infer T } ? T
        : {
            prototype: AbortSignal;
            new(): AbortSignal;
            abort(reason?: any): AbortSignal;
            any(signals: AbortSignal[]): AbortSignal;
            timeout(milliseconds: number): AbortSignal;
        };
}
