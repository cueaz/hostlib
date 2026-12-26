/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import assert from 'node:assert/strict';
import {
  mkdirSync,
  mkdtempDisposableSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { API } from 'typescript/sync';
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
    assert.deepStrictEqual(types, ['A', 'B', 'Shadow']);
    assert.deepStrictEqual(globals, ['parse']);
    assert.deepStrictEqual(declarations.A, {
      lines: [1, 2],
      dependencies: ['sample#B'],
    });
    assert.deepStrictEqual(declarations.B?.dependencies, ['sample#A']);
    assert.deepStrictEqual(declarations.Shadow?.dependencies, []);
    assert.deepStrictEqual(declarations.parse, {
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
    assert.deepStrictEqual(surface.types, ['Runtime', 'View']);
    assert.deepStrictEqual(surface.exports, ['Runtime']);
    assert.strictEqual(Object.getPrototypeOf(surface.aliases), null);
    assert.deepStrictEqual(
      { ...surface.aliases },
      {
        Runtime: 'base#Item',
        View: 'base#Item',
      },
    );
  });
  it('rejects unsupported syntax, invalid input and ambient injection', () => {
    assert.throws(
      () => fixture({ bad: 'declare module "ambient" {}' }),
      /Unsupported/,
    );
    assert.throws(() => fixture({ bad: 'interface Globals {}' }), /Reserved/);
    assert.throws(() => fixture({ bad: 'type Broken = ;' }), /TS1110/);
    assert.throws(() => fixture({ bad: 'type Broken = Unknown;' }), /TS2304/);
    assert.throws(() =>
      fixture({ bad: 'export {}; declare global {var leak: string}' }, false),
    );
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
      assert.deepStrictEqual(surface.declarations.X?.dependencies, [
        `${path}#X`,
      ]);
  });
});

describe('validated emission', () => {
  it('regenerates native entry points deterministically and prunes stale files', {
    timeout: 30000,
  }, async () => {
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
    assert.ok(!readdirSync(base).includes('stale'));
    assert.ok(
      readFileSync(join(base, 'fs/promises.js'), 'utf8').includes(
        "export * from 'node:fs/promises'",
      ),
    );
    assert.deepStrictEqual(await build(), first);
  });
  it('rejects a valid signature that silently loses a host dependency', {
    timeout: 30000,
  }, async () => {
    using dir = mkdtempDisposableSync(join(tmpdir(), 'hostlib-drift-'));
    using api = new API();
    const entries = projectNode(api);
    const fs = entries.find((entry) => entry.path === 'node/fs/promises')!;
    fs.text = fs.text.replaceAll('PathLike | FileHandle', 'PathLike');
    await assert.rejects(
      emit(api, entries, ['node'], dir.path),
      /Source declaration changed in node\/fs\/promises/,
    );
    assert.deepStrictEqual(readdirSync(dir.path), []);
  });
  it('rejects primitive changes even when every dependency is unchanged', async () => {
    using dir = mkdtempDisposableSync(join(tmpdir(), 'hostlib-primitive-'));
    using api = new API();
    const entries = projectNode(api);
    const fs = entries.find((entry) => entry.path === 'node/fs/promises')!;
    fs.text = fs.text.replace('Promise<string>', 'Promise<number>');
    await assert.rejects(
      emit(api, entries, ['node'], dir.path),
      (error: Error) =>
        error.message.includes(
          'Source declaration changed in node/fs/promises',
        ),
    );
  });

  it('checks the generated global contract outside the original source range', {
    timeout: 60000,
  }, async () => {
    using dir = mkdtempDisposableSync(join(tmpdir(), 'hostlib-facade-'));
    using api = new API();
    const entries = projectWeb(api);
    const page = entries.find((e) => e.path === 'web/globals/window')!;
    const original = page.text;
    for (const changed of ['readonly URL: number;', 'URL: typeof URL;']) {
      page.text = original.replace('readonly URL: typeof URL;', changed);
      await assert.rejects(
        emit(api, entries, ['web'], dir.path),
        (error: Error) =>
          error.message.includes(
            'Global contract drift in web/globals/window#URL',
          ),
      );
    }
    for (const injection of [
      'declare global { var hostlibLeak: number; }',
      'export as namespace HostlibLeak;',
    ]) {
      page.text = `${original}\n${injection}`;
      await assert.rejects(
        emit(api, entries, ['web'], dir.path),
        (error: Error) =>
          error.message.includes(
            'Unexpected ambient exposure in web/globals/window',
          ),
      );
    }
  });

  it('restores replaced packages if a later move fails', {
    timeout: 30000,
  }, async () => {
    using dir = mkdtempDisposableSync(join(tmpdir(), 'hostlib-rollback-'));
    using api = new API();
    mkdirSync(join(dir.path, 'node/dist'), { recursive: true });
    writeFileSync(join(dir.path, 'node/dist/previous'), 'ok');
    // A file at the CLI destination prevents the second directory rename.
    writeFileSync(join(dir.path, 'cli'), 'blocked');
    await assert.rejects(
      emit(api, projectNode(api), ['node', 'cli'], dir.path),
    );
    assert.strictEqual(
      readFileSync(join(dir.path, 'node/dist/previous'), 'utf8'),
      'ok',
    );
    assert.strictEqual(readFileSync(join(dir.path, 'cli'), 'utf8'), 'blocked');
    assert.deepStrictEqual(readdirSync(dir.path).sort(), ['cli', 'node']);
  });
  it('keeps the last good output on graph, type and runtime failures', {
    timeout: 30000,
  }, async () => {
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
    await assert.rejects(build(), /Dangling reference/);
    edges.pop();
    buffer.surface.exports.push('unknownExport');
    await assert.rejects(build(), /unknownExport/);
    buffer.surface.exports.pop();
    const original = buffer.text;
    buffer.text = `/// <reference lib="dom" />\n${original}`;
    await assert.rejects(build(), /Unexpected declaration dependency/);
    buffer.text = `${original}\nexport type Broken = Missing;`;
    await assert.rejects(build(), /TS2304/);
    assert.strictEqual(readFileSync(join(base, 'previous'), 'utf8'), 'ok');
    assert.deepStrictEqual(readdirSync(dir.path), ['node']);
  });
});
