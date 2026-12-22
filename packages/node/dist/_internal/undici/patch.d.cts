/**
 * @license
 * Adapted from undici-types@8.9.0
 * Copyright (c) Matteo Collina and Undici contributors
 * Modifications Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 * See dist/undici-LICENSE.txt in the package.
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
