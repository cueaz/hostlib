/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

type Target = { types: string; default: string };
export type ExportMap = Record<string, Target | null>;

// hostlib exports use exact subpaths and trailing wildcards. The most
// specific match wins, including an explicit block on a private subtree.
export const resolveExport = (exports: ExportMap, key: string): Target => {
  const pattern = Object.hasOwn(exports, key)
    ? key
    : Object.keys(exports)
        .filter(
          (name) => name.endsWith('/*') && key.startsWith(name.slice(0, -1)),
        )
        .sort((a, b) => b.length - a.length)[0];
  const target = pattern && exports[pattern];
  if (!target) throw new Error(`Unpublished entry ${key}`);
  const suffix = key.slice(pattern.length - 1);
  const expand = (value: string) => {
    const path = pattern === key ? value : value.replace('*', () => suffix);
    if (
      !path.startsWith('./dist/') ||
      path.includes('\\') ||
      path
        .slice(2)
        .split('/')
        .some((part) => !part || part === '.' || part === '..')
    )
      throw new Error(`Invalid export target ${path}`);
    return path;
  };
  return { types: expand(target.types), default: expand(target.default) };
};
