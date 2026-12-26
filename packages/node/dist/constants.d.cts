/**
 * @license
 * Adapted by hostlib from @types/node@26.6.12
 * Copyright (c) Microsoft Corporation.
 * SPDX-License-Identifier: MIT
 * See dist/LICENSES/node.txt and dist/LICENSES/node-docs.txt in the package.
 */
declare const constants:
        & typeof import("./os.cjs").constants.dlopen
        & typeof import("./os.cjs").constants.errno
        & typeof import("./os.cjs").constants.priority
        & typeof import("./os.cjs").constants.signals
        & typeof import("./fs.cjs").constants
        & typeof import("./crypto.cjs").constants;
export = constants;
