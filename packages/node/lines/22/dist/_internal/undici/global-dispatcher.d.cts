/**
 * @license
 * Adapted by hostlib from undici-types@6.21.0
 * Copyright (c) Matteo Collina and Undici contributors
 * SPDX-License-Identifier: MIT
 * See dist/LICENSES/undici.txt in the package.
 */
import Dispatcher from "./dispatcher.cjs";
export {
  getGlobalDispatcher,
  setGlobalDispatcher
}
declare function setGlobalDispatcher<DispatcherImplementation extends Dispatcher>(dispatcher: DispatcherImplementation): void;
declare function getGlobalDispatcher(): Dispatcher;
