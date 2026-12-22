/**
 * @license
 * Adapted from undici-types@7.24.6
 * Copyright (c) Matteo Collina and Undici contributors
 * Modifications Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 * See undici-LICENSE.txt in the package.
 */
type AutocompletePrimitiveBaseType<T> =
  T extends string ? string :
    T extends number ? number :
      T extends boolean ? boolean :
        never
export type Autocomplete<T> = T | (AutocompletePrimitiveBaseType<T> & Record<never, never>)
