/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */
// Adapted by hostlib from undici-types@8.9.0. See the accompanying upstream license.
import { URL } from "../scope.cjs";
declare function setGlobalOrigin (origin: string | URL | undefined): void
declare function getGlobalOrigin (): URL | undefined
export {
  setGlobalOrigin,
  getGlobalOrigin
}
