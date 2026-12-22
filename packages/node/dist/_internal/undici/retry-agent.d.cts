/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */
// Adapted by hostlib from undici-types@8.9.0. See the accompanying upstream license.
import Dispatcher from "./dispatcher.cjs"
import RetryHandler from "./retry-handler.cjs"
export default RetryAgent
declare class RetryAgent extends Dispatcher {
  constructor (dispatcher: Dispatcher, options?: RetryHandler.RetryOptions)
}
