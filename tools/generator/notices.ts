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
  copyrights: string[],
  license: 'MIT' | 'Apache-2.0',
) =>
  [
    '/**',
    ' * @license',
    ` * Adapted by hostlib from ${source}`,
    ...copyrights.map((line) => ` * ${line}`),
    ` * SPDX-License-Identifier: ${license}`,
    ` * See ${notice} in the package.`,
    ' */',
  ].join('\n');
