/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { deepStrictEqual, match } from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { changes, inventory } from '../supply.ts';

const git = (...args: string[]) =>
  execFileSync('git', args, { encoding: 'utf8' });

const manifests = [
  'apps/cli',
  'packages/node',
  'packages/web',
  'packages/workerd',
  'packages/unplugin',
].map((dir) => `${dir}/package.json`);

const allowed = new Set([
  ...manifests,
  'package.json',
  'pnpm-lock.yaml',
  'pnpm-workspace.yaml',
  'packages/node/versions.json',
]);

const generated =
  /^(?:apps\/cli\/dist\/[\w.-]+\.json|packages\/(?:web|node|workerd)\/dist\/.+|packages\/node\/lines\/\d+\/.+)$/;

const normalizeRoot = (text: string) => {
  const root = JSON.parse(text);
  for (const [name, value] of Object.entries(root.devDependencies))
    if (/^node\d+$/.test(name) && value === 'catalog:')
      delete root.devDependencies[name];
  return root;
};

const input =
  /^ {2}(?:'?(?:@types\/node|@cloudflare\/workers-types|@webref\/[a-z]+|@mdn\/browser-compat-data|workerd|kdljs|webidl2|bcd-idl-mapper|jsonc-parser)'?: |node\d+: npm:@types\/node@)\d+\.\d+\.\d+$/;

const generator =
  /^ {2}'@typescript\/dom-lib-generator': https:\/\/codeload\.github\.com\/microsoft\/TypeScript-DOM-lib-generator\/tar\.gz\/[a-f0-9]{40}$/;

const workspace = (text: string) =>
  text.split('\n').filter((line) => !input.test(line) && !generator.test(line));

// Only read the original tree and the proposed index. Never load patched files.
export const validateIndex = () => {
  const files: { path: string; deleted: boolean }[] = [];
  const fields = git('diff', '--cached', '--raw', '--no-renames', '-z').split(
    '\0',
  );
  for (let i = 0; i < fields.length - 1; i += 2) {
    const path = fields[i + 1]!;
    if (!allowed.has(path) && !generated.test(path))
      throw new Error(`Unexpected synchronization path ${path}`);
    match(fields[i]!, /^:\d+ (100644|000000) /);
    files.push({ path, deleted: fields[i]!.split(' ')[1] === '000000' });
  }
  const before = (file: string) => git('show', `HEAD:${file}`);
  const after = (file: string) => git('show', `:${file}`);
  if (fields.includes('pnpm-lock.yaml'))
    changes(
      inventory(before('pnpm-lock.yaml')),
      inventory(after('pnpm-lock.yaml')),
    );
  for (const file of manifests) {
    const original = JSON.parse(before(file));
    const candidate = JSON.parse(after(file));
    if (typeof candidate.version !== 'string')
      throw new Error('Invalid package version');
    match(candidate.version, /^\d+\.\d+\.\d+$/);
    if (
      original.version.startsWith('0.') &&
      !candidate.version.startsWith('0.')
    )
      throw new Error(
        'Graduation from 0.x requires an explicit manifest change on main',
      );
    deepStrictEqual(candidate, { ...original, version: candidate.version });
  }
  deepStrictEqual(
    normalizeRoot(after('package.json')),
    normalizeRoot(before('package.json')),
  );
  deepStrictEqual(
    workspace(after('pnpm-workspace.yaml')),
    workspace(before('pnpm-workspace.yaml')),
  );
  return files;
};

if (import.meta.main) validateIndex();
