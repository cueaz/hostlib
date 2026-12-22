/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { fileURLToPath } from 'node:url';
import type { API } from 'typescript/sync';
import pkg from '../../packages/node/package.json' with { type: 'json' };
import { analyze, type Entry } from './graph.ts';
import { options, validate } from './program.ts';

export const projectNode = (api: API): Entry[] => {
  const entries = Object.keys(pkg.exports).map((key) => {
    const path = key.replace('./', 'node/');
    const source = `contracts/${path}.d.ts`;
    return {
      path,
      source,
      filename: fileURLToPath(new URL(`../${source}`, import.meta.url)),
    };
  });
  using program = api.createProgram(
    entries.map((entry) => entry.filename),
    options,
  );
  validate(program);
  const inputs = entries.map(({ path, filename, source }) => {
    const file = program.getSourceFile(filename);
    if (!file) throw new Error(`Missing input: ${source}`);
    return { path, source, file, ambient: false };
  });
  const surfaces = analyze(program.getProject().checker, inputs);
  return inputs.map(({ path, file }) => {
    const surface = surfaces.get(path)!;
    return {
      path,
      surface,
      original: file.text,
      text: file.text,
      ...(surface.globals ? {} : { native: path.replace('node/', 'node:') }),
    };
  });
};
