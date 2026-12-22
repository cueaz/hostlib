/**
 * @license
 * Adapted from @types/node@24.19.5
 * Copyright (c) Microsoft Corporation.
 * Modifications Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 * See node-LICENSE.txt and node-docs-LICENSE.txt in the package.
 */
declare const constants:
        & typeof import("./os.cjs").constants.dlopen
        & typeof import("./os.cjs").constants.errno
        & typeof import("./os.cjs").constants.priority
        & typeof import("./os.cjs").constants.signals
        & typeof import("./fs.cjs").constants
        & typeof import("./crypto.cjs").constants;
export = constants;
