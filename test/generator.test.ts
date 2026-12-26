/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import {
  mkdirSync,
  mkdtempDisposableSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { API } from 'typescript/sync';
import { describe, expect, it } from 'vitest';
import { emit } from '../tools/generator/emit.ts';
import { analyze } from '../tools/generator/graph.ts';
import { projectNode } from '../tools/generator/node.ts';
import { options, validate } from '../tools/generator/program.ts';

import { projectWeb } from '../tools/generator/web.ts';

const fixture = (files: Record<string, string>, ambient = true) => {
  using dir = mkdtempDisposableSync(join(tmpdir(), 'hostlib-test-'));
  const inputs = Object.entries(files).map(([path, text]) => {
    const filename = join(dir.path, `${path}.d.ts`);
    writeFileSync(filename, text);
    return { filename, path };
  });
  using api = new API();
  using program = api.createProgram(
    inputs.map((input) => input.filename),
    options,
  );
  validate(program);
  return analyze(
    program.getProject().checker,
    inputs.map(({ filename, path }) => ({
      file: program.getSourceFile(filename)!,
      path,
      source: `${path}.d.ts`,
      ambient,
    })),
  );
};

describe('declaration graph', () => {
  it('merges overloads, preserves cycles and excludes shadowed names', () => {
    const { declarations, globals, types } = fixture({
      sample: [
        'interface A { next: B }',
        'interface A { value: number }',
        'interface B { next: A }',
        'interface Shadow<A> { B: A }',
        'declare function parse(value: A): B;',
        'declare function parse(value: string): A;',
      ].join('\n'),
    }).get('sample')!;
    expect(types).toEqual(['A', 'B', 'Shadow']);
    expect(globals).toEqual(['parse']);
    expect(declarations.A).toEqual({
      lines: [1, 2],
      dependencies: ['sample#B'],
    });
    expect(declarations.B?.dependencies).toEqual(['sample#A']);
    expect(declarations.Shadow?.dependencies).toEqual([]);
    expect(declarations.parse).toEqual({
      lines: [5, 6],
      dependencies: ['sample#A', 'sample#B'],
    });
  });
  it('tracks renamed value and type exports independently', () => {
    const graph = fixture(
      {
        base: 'export interface Item {}\nexport declare const Item: {new(): Item};',
        api: "export {Item as Runtime, type Item as View} from './base.js';",
      },
      false,
    );
    const surface = graph.get('api')!;
    expect(surface.types).toEqual(['Runtime', 'View']);
    expect(surface.exports).toEqual(['Runtime']);
    expect(surface.aliases).toEqual({
      Runtime: 'base#Item',
      View: 'base#Item',
    });
  });
  it('rejects unsupported syntax, invalid input and ambient injection', () => {
    expect(() => fixture({ bad: 'declare module "ambient" {}' })).toThrow(
      /Unsupported/,
    );
    expect(() => fixture({ bad: 'interface Globals {}' })).toThrow(/Reserved/);
    expect(() => fixture({ bad: 'type Broken = ;' })).toThrow(/TS1110/);
    expect(() => fixture({ bad: 'type Broken = Unknown;' })).toThrow(/TS2304/);
    expect(() =>
      fixture({ bad: 'export {}; declare global {var leak: string}' }, false),
    ).toThrow();
  });
  it('keeps the same spelling distinct across modules', () => {
    const graph = fixture(
      {
        left: 'export interface X { me: X }',
        right: 'export interface X { me: X }',
      },
      false,
    );
    for (const [path, surface] of graph)
      expect(surface.declarations.X?.dependencies).toEqual([`${path}#X`]);
  });
});

describe('validated emission', () => {
  it('regenerates native entry points deterministically and prunes stale files', async () => {
    using dir = mkdtempDisposableSync(join(tmpdir(), 'hostlib-output-'));
    const base = join(dir.path, 'node/dist');
    mkdirSync(base, { recursive: true });
    writeFileSync(join(base, 'stale'), 'stale');
    using api = new API();
    const build = async () => {
      const entries = projectNode(api);
      await emit(api, entries, ['node'], dir.path);
      return entries.map((entry) => entry.surface);
    };
    const first = await build();
    expect(readdirSync(base)).not.toContain('stale');
    expect(readFileSync(join(base, 'fs/promises.js'), 'utf8')).toContain(
      "export * from 'node:fs/promises'",
    );
    expect(await build()).toEqual(first);
  }, 30000);
  it('rejects a valid signature that silently loses a host dependency', async () => {
    using dir = mkdtempDisposableSync(join(tmpdir(), 'hostlib-drift-'));
    using api = new API();
    const entries = projectNode(api);
    const fs = entries.find((entry) => entry.path === 'node/fs/promises')!;
    fs.text = fs.text.replaceAll('PathLike | FileHandle', 'PathLike');
    await expect(emit(api, entries, ['node'], dir.path)).rejects.toThrow(
      /Source declaration changed in node\/fs\/promises/,
    );
    expect(readdirSync(dir.path)).toEqual([]);
  }, 30000);
  it('rejects primitive changes even when every dependency is unchanged', async () => {
    using dir = mkdtempDisposableSync(join(tmpdir(), 'hostlib-primitive-'));
    using api = new API();
    const entries = projectNode(api);
    const fs = entries.find((entry) => entry.path === 'node/fs/promises')!;
    fs.text = fs.text.replace('Promise<string>', 'Promise<number>');
    await expect(emit(api, entries, ['node'], dir.path)).rejects.toThrow(
      'Source declaration changed in node/fs/promises',
    );
  });

  it('checks the generated global contract outside the original source range', async () => {
    using dir = mkdtempDisposableSync(join(tmpdir(), 'hostlib-facade-'));
    using api = new API();
    const entries = projectWeb(api);
    const page = entries.find((e) => e.path === 'web/globals/window')!;
    const original = page.text;
    for (const changed of ['readonly URL: number;', 'URL: typeof URL;']) {
      page.text = original.replace('readonly URL: typeof URL;', changed);
      await expect(emit(api, entries, ['web'], dir.path)).rejects.toThrow(
        'Global contract drift in web/globals/window#URL',
      );
    }
    for (const injection of [
      'declare global { var hostlibLeak: number; }',
      'export as namespace HostlibLeak;',
    ]) {
      page.text = `${original}\n${injection}`;
      await expect(emit(api, entries, ['web'], dir.path)).rejects.toThrow(
        'Unexpected ambient exposure in web/globals/window',
      );
    }
  }, 60000);

  it('restores replaced packages if a later move fails', async () => {
    using dir = mkdtempDisposableSync(join(tmpdir(), 'hostlib-rollback-'));
    using api = new API();
    mkdirSync(join(dir.path, 'node/dist'), { recursive: true });
    writeFileSync(join(dir.path, 'node/dist/previous'), 'ok');
    // A file at the CLI destination prevents the second directory rename.
    writeFileSync(join(dir.path, 'cli'), 'blocked');
    await expect(
      emit(api, projectNode(api), ['node', 'cli'], dir.path),
    ).rejects.toThrow();
    expect(readFileSync(join(dir.path, 'node/dist/previous'), 'utf8')).toBe(
      'ok',
    );
    expect(readFileSync(join(dir.path, 'cli'), 'utf8')).toBe('blocked');
    expect(readdirSync(dir.path).sort()).toEqual(['cli', 'node']);
  }, 30000);
  it('keeps the last good output on graph, type and runtime failures', async () => {
    using dir = mkdtempDisposableSync(join(tmpdir(), 'hostlib-failure-'));
    const base = join(dir.path, 'node/dist');
    mkdirSync(base, { recursive: true });
    writeFileSync(join(base, 'previous'), 'ok');
    using api = new API();
    const entries = projectNode(api);
    const build = () => emit(api, entries, ['node'], dir.path);
    const buffer = entries.find((entry) => entry.path === 'node/buffer')!;
    const edges = buffer.surface.declarations.Buffer!.dependencies;
    edges.push('missing#X');
    await expect(build()).rejects.toThrow(/Dangling reference/);
    edges.pop();
    buffer.surface.exports.push('unknownExport');
    await expect(build()).rejects.toThrow(/unknownExport/);
    buffer.surface.exports.pop();
    const original = buffer.text;
    buffer.text = `/// <reference lib="dom" />\n${original}`;
    await expect(build()).rejects.toThrow(/Unexpected declaration dependency/);
    buffer.text = `${original}\nexport type Broken = Missing;`;
    await expect(build()).rejects.toThrow(/TS2304/);
    expect(readFileSync(join(base, 'previous'), 'utf8')).toBe('ok');
    expect(readdirSync(dir.path)).toEqual(['node']);
  }, 30000);
});
