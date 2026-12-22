/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

// The hostlib copyright covers our contributions. Keep upstream attribution
// and license texts alongside the adapted declarations in every package.
export const banner = (license: 'MIT' | 'MIT AND Apache-2.0' = 'MIT') => `/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: ${license}
 */`;

export const attribution = (source: string) =>
  `${banner('MIT AND Apache-2.0')}
// Adapted by hostlib from ${source}. See the accompanying upstream license.`;
