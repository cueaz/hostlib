/**
 * @license
 * Adapted from undici-types@8.9.0
 * Copyright (c) Matteo Collina and Undici contributors
 * Modifications Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 * See dist/undici-LICENSE.txt in the package.
 */
import Errors from "./errors.cjs"
export default MockErrors
declare namespace MockErrors {
  /** The request does not match any registered mock dispatches. */
  export class MockNotMatchedError extends Errors.UndiciError {
    constructor (message?: string)
    name: 'MockNotMatchedError'
    code: 'UND_MOCK_ERR_MOCK_NOT_MATCHED'
  }
}
