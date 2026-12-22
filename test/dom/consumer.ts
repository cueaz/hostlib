/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { globals as page } from '@hostlib/web/globals/window';
import { globals as worker } from '@hostlib/web/globals/worker';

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

import { readFile } from '@hostlib/node/fs/promises';
import { globals as node } from '@hostlib/node/globals';

const controller = new node.AbortController();
await readFile('package.json', { signal: controller.signal });
// @ts-expect-error A consumer global must not enter Node's scope.
node.global.consumerOnly;
// @ts-expect-error DOM declarations cannot extend the Node environment.
node.global.document;
// @ts-expect-error Node module imports must stay explicit.
process.cwd();
