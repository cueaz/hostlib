/**
 * @license
 * Adapted by hostlib from workerd@1.20261223.1/2026-12-23.d.ts
 * Copyright (c) Cloudflare. All rights reserved.
 * Copyright (c) Microsoft Corporation. All rights reserved.
 * SPDX-License-Identifier: Apache-2.0
 * See dist/LICENSES/workerd.txt in the package.
 */
import type { Socket, SocketAddress, SocketOptions } from '../globals.js';
declare function _connect(address: string | SocketAddress, options?: SocketOptions): Socket;
export { _connect as connect };
