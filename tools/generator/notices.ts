/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

export const banner = () => `/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */`;

export const attribution = (
  source: string,
  notice: string,
  copyrights: string[] = [],
  license: 'MIT' | 'MIT AND Apache-2.0' = 'MIT AND Apache-2.0',
) =>
  [
    '/**',
    ' * @license',
    ` * Adapted from ${source}`,
    ...copyrights.map((line) => ` * ${line}`),
    ' * Modifications Copyright 2026-present cueaz',
    ` * SPDX-License-Identifier: ${license}`,
    ` * See ${notice} in the package.`,
    ' */',
  ].join('\n');
