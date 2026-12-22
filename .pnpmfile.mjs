/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

export const hooks = {
  /** @param {Record<string, unknown>} manifest */
  beforePacking(manifest) {
    if (
      typeof manifest.name === 'string' &&
      (manifest.name === 'hostlib' || manifest.name.startsWith('@hostlib/'))
    ) {
      delete manifest.devDependencies;
      delete manifest.scripts;
    }
    return manifest;
  },
};
