/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { mkdirSync, mkdtempDisposableSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { API } from 'typescript/sync';
import { analyze, type Entry } from './graph.ts';
import { nodeSources, nodeVersion } from './node-source.ts';
import { options, validate } from './program.ts';

export const projectNode = (api: API): Entry[] => {
  using dir = mkdtempDisposableSync(join(tmpdir(), 'hostlib-node-'));
  mkdirSync(join(dir.path, 'fs'));
  writeFileSync(join(dir.path, 'package.json'), '{"type":"module"}');
  const source = `@types/node@${nodeVersion}`;
  const entries = Object.entries(nodeSources(api)).map(([path, entry]) => {
    const filename = join(dir.path, `${path.slice('node/'.length)}.d.ts`);
    writeFileSync(
      filename,
      `/// <reference lib="esnext.float16" />\n// Adapted by hostlib from ${source}. See node-LICENSE.txt.\n${entry.text}\n`,
    );
    return { path, filename, source, origins: entry.origins };
  });
  using program = api.createProgram(
    entries.map((entry) => entry.filename),
    options,
  );
  validate(program);
  const inputs = entries.map(({ path, filename, source, origins }) => {
    const file = program.getSourceFile(filename);
    if (!file) throw new Error(`Missing input: ${source}`);
    return { path, source, file, ambient: false, origins };
  });
  const surfaces = analyze(program.getProject().checker, inputs);
  return inputs.map(({ path, file, origins }) => {
    const surface = surfaces.get(path)!;
    surface.origins = origins;
    return {
      path,
      surface,
      text: file.text,
      original: file.text,
      ...(surface.globals ? {} : { native: path.replace('node/', 'node:') }),
    };
  });
};
