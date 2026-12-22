/**
 * @license
 * Adapted by hostlib from undici-types@6.21.0
 * Copyright (c) Matteo Collina and Undici contributors
 * SPDX-License-Identifier: MIT
 * See dist/LICENSES/undici.txt in the package.
 */
import { URL } from "../scope.cjs";
export {
	setGlobalOrigin,
	getGlobalOrigin
}
declare function setGlobalOrigin(origin: string | URL | undefined): void;
declare function getGlobalOrigin(): URL | undefined;
