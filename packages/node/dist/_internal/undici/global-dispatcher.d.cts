/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */
// Adapted by hostlib from undici-types@8.9.0. See the accompanying upstream license.
import Dispatcher from "./dispatcher.cjs"
declare function setGlobalDispatcher<DispatcherImplementation extends Dispatcher> (dispatcher: DispatcherImplementation): void
declare function getGlobalDispatcher (): Dispatcher
export {
  getGlobalDispatcher,
  setGlobalDispatcher
}
