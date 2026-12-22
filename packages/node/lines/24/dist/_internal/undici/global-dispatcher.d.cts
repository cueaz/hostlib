/**
 * @license
 * Adapted by hostlib from undici-types@7.24.6
 * Copyright (c) Matteo Collina and Undici contributors
 * SPDX-License-Identifier: MIT
 * See dist/LICENSES/undici.txt in the package.
 */
import Dispatcher from "./dispatcher.cjs"
declare function setGlobalDispatcher<DispatcherImplementation extends Dispatcher> (dispatcher: DispatcherImplementation): void
declare function getGlobalDispatcher (): Dispatcher
export {
  getGlobalDispatcher,
  setGlobalDispatcher
}
