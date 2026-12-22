/**
 * @license
 * Adapted by hostlib from undici-types@7.24.6
 * Copyright (c) Matteo Collina and Undici contributors
 * SPDX-License-Identifier: MIT
 * See dist/LICENSES/undici.txt in the package.
 */
import { AbortSignal, Event } from "../scope.cjs";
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
