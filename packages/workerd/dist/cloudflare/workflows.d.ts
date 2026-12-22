/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT AND Apache-2.0
 */
// Adapted by hostlib from @cloudflare/workers-types@5.20261217.1/index.d.ts. See the accompanying upstream license.
/**
   * NonRetryableError allows for a user to throw a fatal error
   * that makes a Workflow instance fail immediately without triggering a retry
   */
export class NonRetryableError extends Error {
    public constructor(message: string, name?: string);
  }
