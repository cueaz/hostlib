/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { globals as page } from '@hostlib/web/window';
import { globals as worker } from '@hostlib/web/worker';

declare global {
  var consumerOnly: number;
  interface Window {
    customField: string;
  }
}
window.customField.toUpperCase();
globalThis.consumerOnly.toFixed();
page.self.document.title;
// @ts-expect-error Ambient DOM merging must stay outside the module.
page.window.customField;
// @ts-expect-error Recursive globalThis references must remain local.
page.document.defaultView?.consumerOnly;
// @ts-expect-error A DOM consumer must not give the worker a document.
worker.self.document;
