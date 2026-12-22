/**
 * @license
 * Adapted from undici-types@6.21.0
 * Copyright (c) Matteo Collina and Undici contributors
 * Modifications Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 * See undici-LICENSE.txt in the package.
 */
import Dispatcher from "./dispatcher.cjs";
export declare class RedirectHandler implements Dispatcher.DispatchHandlers {
  constructor(
    dispatch: Dispatcher,
    maxRedirections: number,
    opts: Dispatcher.DispatchOptions,
    handler: Dispatcher.DispatchHandlers,
    redirectionLimitReached: boolean
  );
}
export declare class DecoratorHandler implements Dispatcher.DispatchHandlers {
  constructor(handler: Dispatcher.DispatchHandlers);
}
