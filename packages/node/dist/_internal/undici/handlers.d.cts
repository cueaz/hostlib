/**
 * @license
 * Adapted from undici-types@8.9.0
 * Copyright (c) Matteo Collina and Undici contributors
 * Modifications Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 * See dist/undici-LICENSE.txt in the package.
 */
import Dispatcher from "./dispatcher.cjs"
export declare class RedirectHandler implements Dispatcher.DispatchHandler {
  static buildDispatch (dispatcher: Dispatcher, maxRedirections: number): Dispatcher.Dispatch

  constructor (
    dispatch: Dispatcher.Dispatch,
    maxRedirections: number,
    opts: Dispatcher.DispatchOptions,
    handler: Dispatcher.DispatchHandler
  )
}
export declare class DecoratorHandler implements Dispatcher.DispatchHandler {
  constructor (handler: Dispatcher.DispatchHandler)
}
