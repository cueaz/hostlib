/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { execFileSync } from 'node:child_process';
import { cpSync, lstatSync, mkdirSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { dependencies } from '../dependencies.ts';

export const copyTree = (source: string, dest: string) =>
  cpSync(source, dest, {
    recursive: true,
    errorOnExist: true,
    force: false,
    filter: (path) => {
      if (lstatSync(path).isSymbolicLink())
        throw new Error(`Symlink in generator input: ${path}`);
      return true;
    },
  });

export const stageModules = (dir: string, source: string, names: string[]) => {
  const seen = new Set<string>();
  for (const [root, pkg] of dependencies(source, names)) {
    if (seen.has(pkg.name))
      throw new Error(`Conflicting DOM dependency: ${pkg.name}`);
    seen.add(pkg.name);
    copyTree(root, join(dir, 'node_modules', pkg.name));
  }
};

export const runDom = (dir: string) => {
  const cwd = realpathSync(dir);
  const target = join(cwd, 'generated');
  mkdirSync(target);
  const args = [
    '--permission',
    `--allow-fs-read=${cwd}`,
    `--allow-fs-write=${target}`,
    join(cwd, 'src/build.ts'),
  ];
  const options = {
    cwd,
    env: { LANG: 'C.UTF-8', TZ: 'UTC' },
    timeout: 120000,
    stdio: ['ignore', 'pipe', 'pipe'] as ['ignore', 'pipe', 'pipe'],
  };
  execFileSync(process.execPath, args, options);
};
