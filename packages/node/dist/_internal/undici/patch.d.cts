/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */
// Adapted by hostlib from undici-types@8.9.0. See the accompanying upstream license.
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
