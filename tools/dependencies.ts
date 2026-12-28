/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

export type Manifest = {
  name: string;
  version: string;
  dependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  scripts?: Record<string, string>;
};

export const validName = (name: string) =>
  /^(?:@[\w.-]+\/)?[\w-][\w.-]*$/.test(name);

const manifest = (path: string): Manifest =>
  JSON.parse(readFileSync(join(path, 'package.json'), 'utf8'));

// Follow pnpm's installed edges, not stale entries left in its virtual store.
export const dependencies = (dir: string, names: string[]) => {
  const result = new Map<string, Manifest>();
  const visit = (modules: string, name: string, optional = false) => {
    if (!validName(name)) throw new Error(`Invalid dependency name ${name}`);
    const link = join(modules, name);
    if (optional && !existsSync(link)) return;
    const root = realpathSync(link);
    if (result.has(root)) return;
    const pkg = manifest(root);
    if (!validName(pkg.name)) throw new Error('Invalid package name');
    result.set(root, pkg);
    const parent = dirname(pkg.name.startsWith('@') ? dirname(root) : root);
    for (const dep of Object.keys(pkg.dependencies ?? {})) visit(parent, dep);
    for (const dep of Object.keys({
      ...pkg.peerDependencies,
      ...pkg.optionalDependencies,
    }))
      visit(parent, dep, true);
  };
  for (const name of names) visit(resolve(dir, 'node_modules'), name);
  return result;
};
