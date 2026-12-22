/**
 * @license
 * Adapted from undici-types@6.21.0
 * Copyright (c) Matteo Collina and Undici contributors
 * Modifications Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 * See undici-LICENSE.txt in the package.
 */
import * as globalThis from "../scope.cjs";
import { AbortSignal, Event } from "../scope.cjs";
export type DOMException = typeof globalThis extends { DOMException: infer T }
 ? T
 : any
export interface EventInit {
  bubbles?: boolean
  cancelable?: boolean
  composed?: boolean
}
export interface EventListenerOptions {
  capture?: boolean
}
export interface AddEventListenerOptions extends EventListenerOptions {
  once?: boolean
  passive?: boolean
  signal?: AbortSignal
}
export type EventListenerOrEventListenerObject = EventListener | EventListenerObject
export interface EventListenerObject {
  handleEvent (object: Event): void
}
export interface EventListener {
  (evt: Event): void
}
