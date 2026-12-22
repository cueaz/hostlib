/**
 * @license
 * Adapted from undici-types@8.9.0
 * Copyright (c) Matteo Collina and Undici contributors
 * Modifications Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 * See dist/undici-LICENSE.txt in the package.
 */
import Dispatcher from "./dispatcher.cjs"
declare function setGlobalDispatcher<DispatcherImplementation extends Dispatcher> (dispatcher: DispatcherImplementation): void
declare function getGlobalDispatcher (): Dispatcher
export {
  getGlobalDispatcher,
  setGlobalDispatcher
}
