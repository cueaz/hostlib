/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

export const hooks = {
  /** @param {Record<string, unknown>} manifest */
  beforePacking(manifest) {
    if (manifest.private === true) return manifest;
    delete manifest.devDependencies;
    delete manifest.scripts;
    return manifest;
  },
};
