/**
 * @license
 * Adapted by hostlib from workerd@1.20261223.1/2026-12-23.d.ts
 * Copyright (c) Cloudflare. All rights reserved.
 * Copyright (c) Microsoft Corporation. All rights reserved.
 * SPDX-License-Identifier: Apache-2.0
 * See dist/LICENSES/workerd.txt in the package.
 */
/**
     * NonRetryableError allows for a user to throw a fatal error
     * that makes a Workflow instance fail immediately without triggering a retry
     */
export class NonRetryableError extends Error {
        public constructor(message: string, name?: string);
    }
