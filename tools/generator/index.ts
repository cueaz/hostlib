/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { version } from 'typescript';
import { API } from 'typescript/sync';
import { indexNode } from './node.ts';
import { profiles, projectWeb } from './web.ts';

const output = (name: string) => {
  const dir = new URL(`../../packages/${name}/dist/`, import.meta.url);
  mkdirSync(dir, { recursive: true });
  return dir;
};

const generate = (target = 'all') => {
  if (!['web', 'cli', 'all'].includes(target))
    throw new Error(`Unknown target: ${target}`);
  const web = target === 'cli' ? undefined : output('web');
  const manifest: Record<string, unknown> = {};
  using api = new API();
  using program = api.createProgram([fileURLToPath(import.meta.url)], {
    types: [],
    noResolve: true,
    lib: Object.values(profiles).map((profile) => profile.lib),
  });

  for (const [name, profile] of Object.entries(profiles)) {
    const filename = `lib.${profile.lib}.d.ts`;
    const path = program
      .getSourceFileNames()
      .find((path) => basename(path) === filename);
    const file = path && program.getSourceFile(path);
    if (!file || !program.isSourceFileDefaultLibrary(file))
      throw new Error(`Missing bundled ${filename}`);
    const { text, surface } = projectWeb(file, profile, version);
    manifest[`web/${name}`] = surface;
    if (web) writeFileSync(new URL(`${name}.d.ts`, web), text);
  }
  if (web) {
    writeFileSync(
      new URL('globals.js', web),
      'export const globals = globalThis;\n',
    );
    const pkg = import.meta.resolve('typescript/package.json');
    for (const file of ['LICENSE', 'NOTICE.txt']) {
      copyFileSync(new URL(file, pkg), new URL(`typescript-${file}`, web));
    }
  }
  if (target === 'web') return;
  writeFileSync(
    new URL('manifest.json', output('cli')),
    `${JSON.stringify({ ...manifest, ...indexNode(api) })}\n`,
  );
};

generate(process.argv[2]);
