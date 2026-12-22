/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { deepStrictEqual } from 'node:assert';
import { basename } from 'node:path';
import type { API } from 'typescript/sync';
import { analyze, type Entry } from './graph.ts';
import { options, validate } from './program.ts';

export const verify = (
  api: API,
  probe: string,
  published: Map<string, string>,
  entries: Entry[],
) => {
  using program = api.createProgram([probe], options);
  validate(program);
  const allowed = new Set([probe, ...published.values()]);
  for (const filename of program.getSourceFileNames()) {
    if (allowed.has(filename)) continue;
    if (
      !program.isSourceFileDefaultLibrary(program.getSourceFile(filename)!) ||
      !/^lib\.(es\d+|decorators)[.]/.test(basename(filename))
    )
      throw new Error(`Unexpected declaration dependency: ${filename}`);
  }
  const checker = program.getProject().checker;
  for (const { path, surface } of entries) {
    const file = published.get(path)!;
    const symbol = checker.getSymbolOfSourceFile(file);
    if (!symbol) throw new Error(`Missing emitted module ${path}`);
    const actual = checker
      .getExportsOfModule(symbol)
      .map((s) => s.name)
      .sort();
    deepStrictEqual(
      actual,
      [...new Set([...surface.types, ...surface.exports])].sort(),
      path,
    );
  }
  // Bind the emitted modules together. Compare the original declaration
  // ranges only, excluding the generated Web facade and its header.
  const projected = analyze(
    checker,
    entries.map(({ path, surface, projection }) => ({
      path,
      source: surface.source,
      ambient: !!projection,
      projection,
      file: program.getSourceFile(published.get(path)!)!,
    })),
  );
  for (const { path, surface } of entries) {
    const result = projected.get(path)!;
    deepStrictEqual(result.aliases, surface.aliases, `Alias drift in ${path}`);
    deepStrictEqual(
      result.globalTargets,
      surface.globalTargets,
      `Global binding drift in ${path}`,
    );
    deepStrictEqual(
      Object.keys(result.declarations),
      Object.keys(surface.declarations),
      `Declaration drift in ${path}`,
    );
    for (const [name, record] of Object.entries(surface.declarations)) {
      deepStrictEqual(
        result.declarations[name],
        record,
        `Declaration drift in ${path}#${name}`,
      );
    }
  }
};
