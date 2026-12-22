/**
 * @license
 * Adapted from undici-types@6.21.0
 * Copyright (c) Matteo Collina and Undici contributors
 * Modifications Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 * See undici-LICENSE.txt in the package.
 */
import Dispatcher from "./dispatcher.cjs";
import RetryHandler from "./retry-handler.cjs";
export default Interceptors;
declare namespace Interceptors {
  export type DumpInterceptorOpts = { maxSize?: number }
  export type RetryInterceptorOpts = RetryHandler.RetryOptions
  export type RedirectInterceptorOpts = { maxRedirections?: number }
  export type ResponseErrorInterceptorOpts = { throwOnError: boolean }

  export function createRedirectInterceptor(opts: RedirectInterceptorOpts): Dispatcher.DispatcherComposeInterceptor
  export function dump(opts?: DumpInterceptorOpts): Dispatcher.DispatcherComposeInterceptor
  export function retry(opts?: RetryInterceptorOpts): Dispatcher.DispatcherComposeInterceptor
  export function redirect(opts?: RedirectInterceptorOpts): Dispatcher.DispatcherComposeInterceptor
  export function responseError(opts?: ResponseErrorInterceptorOpts): Dispatcher.DispatcherComposeInterceptor
}
