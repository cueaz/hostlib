/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT AND Apache-2.0
 */
// Adapted by hostlib from @cloudflare/workers-types@5.20261217.1/index.d.ts. See the accompanying upstream license.
import type { EmailMessage, ReadableStream } from '../globals.js';
declare let _EmailMessage: {
    prototype: EmailMessage;
    new (from: string, to: string, raw: ReadableStream | string): EmailMessage;
  };
export { _EmailMessage as EmailMessage };
