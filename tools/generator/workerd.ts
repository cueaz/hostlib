/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { execFileSync } from 'node:child_process';
import {
  mkdirSync,
  mkdtempDisposableSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  isClassDeclaration,
  isFunctionDeclaration,
  isModuleBlock,
  isModuleDeclaration,
  isStringLiteral,
  isTypeAliasDeclaration,
  isVariableStatement,
} from 'typescript/ast/is';
import type { API } from 'typescript/sync';
import { projectAmbient } from './ambient.ts';
import { analyze, type Entry } from './graph.ts';
import { options, validate } from './program.ts';

const metadata = (name: string) =>
  JSON.parse(
    readFileSync(new URL(import.meta.resolve(`${name}/package.json`)), 'utf8'),
  ).version as string;
const version = metadata('@cloudflare/workers-types');
const release = metadata('workerd');
const date = release.split('.')[1]!.replace(/(....)(..)(..)/, '$1-$2-$3');

export const runWorker = (
  script: string,
  modules: Record<string, string> = {},
) => {
  if (release.slice(2) !== version.slice(2))
    throw new Error('Update workerd and workers-types together');
  using dir = mkdtempDisposableSync(join(tmpdir(), 'hostlib-workerd-'));
  const files = Object.entries({ 'test.js': script, ...modules }).map(
    ([name, text], index) => {
      writeFileSync(join(dir.path, `${index}.js`), text);
      return `(name = "${name}", esModule = embed "${index}.js")`;
    },
  );
  const config = join(dir.path, 'test.capnp');
  writeFileSync(
    config,
    `using Workerd = import "/workerd/workerd.capnp";
const config :Workerd.Config = (services = [(name = "hostlib", worker = (
  modules = [${files.join(',')}], compatibilityDate = "${date}"
))]);`,
  );
  return execFileSync(
    fileURLToPath(
      new URL('./bin/workerd', import.meta.resolve('workerd/package.json')),
    ),
    ['test', config],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
  );
};

const inspect = () =>
  JSON.parse(
    runWorker(`
import * as workers from 'cloudflare:workers';
export default {test(){
  const names=new Set();
  for(let value=globalThis;value&&value!==Object.prototype;value=Object.getPrototypeOf(value)){
    for(const key of Object.getOwnPropertyNames(value))names.add(key);
  }
  console.log(JSON.stringify({bindings:[...names],workers:Object.keys(workers)}));
}};`),
  ) as { bindings: string[]; workers: string[] };

export const projectWorkerd = (api: API): Entry[] => {
  const source = `@cloudflare/workers-types@${version}/index.d.ts`;
  const raw = readFileSync(
    new URL(
      './index.d.ts',
      import.meta.resolve('@cloudflare/workers-types/package.json'),
    ),
    'utf8',
  );
  using lease = api.createSourceFile('input.d.ts', raw);
  const file = lease.sourceFile;
  const runtime = inspect();
  const native = new Set<string>();
  const types: string[] = [];
  let isolated = raw;
  for (const node of [...file.statements].reverse()) {
    if (!isModuleDeclaration(node)) continue;
    if (isStringLiteral(node.name)) {
      // Keep upstream line coordinates after removing ambient module blocks.
      const start = node.getStart(file);
      isolated =
        isolated.slice(0, start) +
        raw.slice(start, node.end).replace(/[^\n]/g, '') +
        isolated.slice(node.end);
    } else if (
      node.name.getText(file) === 'CloudflareWorkersModule' &&
      node.body &&
      isModuleBlock(node.body)
    ) {
      for (const member of node.body.statements) {
        if (isTypeAliasDeclaration(member) || isClassDeclaration(member)) {
          const name = member.name!.text;
          const params = member.typeParameters;
          const generics = params?.length
            ? `<${params.map((p) => p.getText(file)).join(', ')}>`
            : '';
          const args = params?.length
            ? `<${params.map((p) => p.name.text).join(', ')}>`
            : '';
          types.push(
            `export type ${name}${generics} = Workers.${name}${args};`,
          );
        }
        if (isFunctionDeclaration(member) || isClassDeclaration(member))
          native.add(member.name!.text);
        else if (isVariableStatement(member))
          for (const d of member.declarationList.declarations)
            native.add(d.name.getText(file));
      }
    }
  }
  using dir = mkdtempDisposableSync(join(tmpdir(), 'hostlib-cf-'));
  const root = join(dir.path, 'globals.d.ts');
  writeFileSync(root, isolated);
  const globals = projectAmbient(
    api,
    root,
    'workerd/globals',
    source,
    'ServiceWorkerGlobalScope',
    new Set(runtime.bindings),
  );
  writeFileSync(root, globals.text);
  const exports = [...native]
    .filter((name) => runtime.workers.includes(name))
    .sort();
  if (!exports.includes('WorkerEntrypoint'))
    throw new Error('Missing WorkerEntrypoint');
  const text = [
    `// Adapted by hostlib from ${source}`,
    "import type { Cloudflare, Rpc, CloudflareWorkersModule as Workers } from '../globals.js';",
    ...types,
    ...exports.map(
      (name) => `export declare const ${name}: typeof Workers.${name};`,
    ),
    '',
  ].join('\n');
  const path = 'workerd/cloudflare/workers';
  const filename = join(dir.path, 'cloudflare/workers.d.ts');
  mkdirSync(join(dir.path, 'cloudflare'));
  writeFileSync(filename, text);
  using program = api.createProgram([root, filename], options);
  validate(program);
  const surface = analyze(program.getProject().checker, [
    {
      file: program.getSourceFile(root)!,
      ambient: true,
      path: globals.path,
      source,
      projection: globals.projection,
    },
    {
      file: program.getSourceFile(filename)!,
      ambient: false,
      path,
      source: '@hostlib/workerd/cloudflare/workers.d.ts',
    },
  ]).get(path)!;
  return [
    globals,
    { path, surface, text, original: text, native: 'cloudflare:workers' },
  ];
};

export const verifyWorker = (dist: string, names: string[]) => {
  runWorker(
    `import * as native from 'cloudflare:workers';
import * as output from './cloudflare/workers.js';
import { globals } from './globals.js';

export default {
  async test() {
    const expected = ${JSON.stringify(names)};
    if (globals !== globalThis || typeof globals.fetch !== 'function')
      throw new Error('Wrong global scope');
    if (Object.keys(output).length !== expected.length)
      throw new Error('Unexpected cloudflare:workers exports');
    for (const key of expected) {
      if (!(key in output) || !(key in native) || output[key] !== native[key])
        throw new Error('Invalid native export ' + key);
    }
    const request = new globals.Request('https://example.test/path');
    if (await new globals.Response(request.url).text() !== request.url)
      throw new Error('Request/Response failed');
  }
};`,
    {
      'cloudflare/workers.js': readFileSync(
        join(dist, 'cloudflare/workers.js'),
        'utf8',
      ),
      'globals.js': readFileSync(join(dist, 'globals.js'), 'utf8'),
    },
  );
};
