/**
 * @license
 * Adapted by hostlib from undici-types@7.24.6
 * Copyright (c) Matteo Collina and Undici contributors
 * SPDX-License-Identifier: MIT
 * See dist/LICENSES/undici.txt in the package.
 */
import Dispatcher from "./dispatcher.cjs"
export declare class RedirectHandler implements Dispatcher.DispatchHandler {
  constructor (
    dispatch: Dispatcher.Dispatch,
    maxRedirections: number,
    opts: Dispatcher.DispatchOptions,
    handler: Dispatcher.DispatchHandler,
    redirectionLimitReached: boolean
  )
}
export declare class DecoratorHandler implements Dispatcher.DispatchHandler {
  constructor (handler: Dispatcher.DispatchHandler)
}
