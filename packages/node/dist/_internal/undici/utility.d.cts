/**
 * @license
 * Adapted by hostlib from undici-types@8.9.0
 * Copyright (c) Matteo Collina and Undici contributors
 * SPDX-License-Identifier: MIT
 * See dist/LICENSES/undici.txt in the package.
 */
type AutocompletePrimitiveBaseType<T> =
  T extends string ? string :
    T extends number ? number :
      T extends boolean ? boolean :
        never
export type Autocomplete<T> = T | (AutocompletePrimitiveBaseType<T> & Record<never, never>)
