/**
 * @license
 * Adapted from @cloudflare/workers-types@5.20261217.1/index.d.ts
 * Copyright (c) Cloudflare. All rights reserved.
 * Copyright (c) Microsoft Corporation. All rights reserved.
 * Modifications Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT AND Apache-2.0
 * See dist/workerd-LICENSE.txt in the package.
 */
import type { Socket, SocketAddress, SocketOptions } from '../globals.js';
declare function _connect(
    address: string | SocketAddress,
    options?: SocketOptions,
  ): Socket;
export { _connect as connect };
