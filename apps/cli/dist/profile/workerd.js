/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempDisposableSync, readFileSync, writeFileSync, } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isClassDeclaration, isExportAssignment, isFunctionDeclaration, isIdentifier, isInterfaceDeclaration, isModuleBlock, isModuleDeclaration, isStringLiteral, isTypeAliasDeclaration, isVariableStatement, } from 'typescript/ast/is';
import { projectAmbient } from './ambient.js';
import { analyze } from './graph.js';
import { auditGlobals, auditWorker } from './inventory.js';
import { attribution } from './notices.js';
import { options, validate } from './program.js';
const metadata = (name) => JSON.parse(readFileSync(new URL(import.meta.resolve(`${name}/package.json`)), 'utf8')).version;
const version = () => metadata('@cloudflare/workers-types');
export const release = metadata('workerd');
const releaseDate = (v) => {
    const match = /^\d+\.(\d{4})(\d{2})(\d{2})\.(\d+)$/.exec(v);
    if (!match)
        throw new Error(`Unknown Cloudflare version format: ${v}`);
    return { date: `${match[1]}-${match[2]}-${match[3]}`, patch: match[4] };
};
export const { date, patch } = releaseDate(release);
export const standard = {
    compatibilityDate: date,
    compatibilityFlags: [],
};
export const validateProfile = (profile) => {
    const { compatibilityDate: day, compatibilityFlags: flags } = profile;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) ||
        !Number.isFinite(Date.parse(day)) ||
        new Date(day).toISOString().slice(0, 10) !== day ||
        day > date)
        throw new Error(`Invalid compatibility date (maximum ${date}): ${day}`);
    if (new Set(flags).size !== flags.length ||
        flags.some((flag) => !/^[a-z][a-z0-9_]*$/.test(flag)))
        throw new Error('Invalid or duplicate compatibility flag');
    if (profile.experimental && (day !== date || flags.length))
        throw new Error('Experimental RTTI cannot be combined with a date or flags');
};
export const workerInputs = () => ({
    '@cloudflare/workers-types': version(),
    workerd: release,
    ...standard,
});
export const runWorker = (script, modules = {}, profile = standard) => {
    validateProfile(profile);
    using dir = mkdtempDisposableSync(join(tmpdir(), 'hostlib-workerd-'));
    const files = Object.entries({ 'test.js': script, ...modules }).map(([name, text], index) => {
        writeFileSync(join(dir.path, `${index}.js`), text);
        return `(name = "${name}", esModule = embed "${index}.js")`;
    });
    const config = join(dir.path, 'test.capnp');
    writeFileSync(config, `using Workerd = import "/workerd/workerd.capnp";
const config :Workerd.Config = (services = [(name = "hostlib", worker = (
  modules = [${files.join(',')}], compatibilityDate = "${profile.compatibilityDate}", compatibilityFlags = ${JSON.stringify(profile.compatibilityFlags)}
))]);`);
    return execFileSync(fileURLToPath(new URL('./bin/workerd', import.meta.resolve('workerd/package.json'))), ['test', '--experimental', config], {
        maxBuffer: 32 * 1024 * 1024,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
    });
};
const runtimeTypes = (profile) => {
    validateProfile(profile);
    const path = profile.experimental
        ? 'experimental'
        : [profile.compatibilityDate, ...profile.compatibilityFlags].join('+');
    const worker = readFileSync(new URL('./worker.mjs', import.meta.resolve('workerd/package.json')), 'utf8');
    const result = runWorker(`
import generator from './generator.mjs';
export default { async test(){
  const response=await generator.fetch(new Request('https://types.invalid/${path}'));
  const body=await response.text();
  if(!response.ok) throw new Error(body);
  console.log(JSON.stringify(body));
}};`, { 'generator.mjs': worker }, {
        // workerd's types/scripts/config.capnp specifies the execution ABI of
        // generator.mjs. The request path above selects the consumer's date.
        compatibilityDate: '2024-01-01',
        compatibilityFlags: ['nodejs_compat', 'rtti_api'],
    });
    return {
        raw: JSON.parse(result),
        source: `workerd@${release}/${path}.d.ts`,
    };
};
export const standardTypes = () => {
    const declarations = releaseDate(version());
    if (date !== declarations.date || patch !== declarations.patch)
        throw new Error('Update workerd and workers-types together');
    return runtimeTypes(standard);
};
const inspect = (profile) => JSON.parse(runWorker(`
import * as workers from 'cloudflare:workers';
export default {test(){
  const names=new Set();
  for(let value=globalThis;value&&value!==Object.prototype;value=Object.getPrototypeOf(value)){
    for(const key of Object.getOwnPropertyNames(value))names.add(key);
  }
  console.log(JSON.stringify({bindings:[...names],workers:Object.keys(workers)}));
}};`, {}, profile));
// Follow the public export assignment instead of depending on the internal
// namespace name used by a specific workers-types release.
export const readWorkers = (api, raw) => {
    using lease = api.createSourceFile('input.d.ts', raw);
    const file = lease.sourceFile;
    const assignments = file.statements.flatMap((statement) => {
        if (!isModuleDeclaration(statement) ||
            !isStringLiteral(statement.name) ||
            statement.name.text !== 'cloudflare:workers' ||
            !statement.body ||
            !isModuleBlock(statement.body))
            return [];
        return statement.body.statements.filter(isExportAssignment);
    });
    const assignment = assignments[0];
    if (assignments.length !== 1 ||
        !assignment?.isExportEquals ||
        !isIdentifier(assignment.expression))
        throw new Error('Review cloudflare:workers export assignment');
    const namespace = assignment.expression.text;
    const modules = new Map();
    const native = new Set();
    const types = new Set();
    let isolated = raw;
    for (const node of [...file.statements].reverse()) {
        if (!isModuleDeclaration(node))
            continue;
        if (isStringLiteral(node.name)) {
            const id = node.name.text;
            if (id !== 'cloudflare:workers') {
                if (!node.body ||
                    !isModuleBlock(node.body) ||
                    !(id === 'assets:*' || /^cloudflare:[a-z0-9_-]+$/.test(id)))
                    throw new Error(`Unsupported Workers module: ${id}`);
                const group = modules.get(id) ?? {
                    body: [],
                    refs: new Set(),
                };
                const visit = (part) => {
                    if (isIdentifier(part))
                        group.refs.add(part.text);
                    part.forEachChild(visit);
                };
                const body = node.body.statements.map((member) => {
                    visit(member);
                    const text = member.getText(file);
                    if (id === 'assets:*') {
                        if (!isVariableStatement(member))
                            throw new Error('Review assets:* declaration');
                        return member.declarationList.declarations
                            .map((d) => `readonly ${d.getText(file)};`)
                            .join('\n');
                    }
                    const doc = member
                        .getFullText(file)
                        .slice(0, member.getStart(file) - member.getFullStart())
                        .trim();
                    const prefix = text.startsWith('export ')
                        ? ''
                        : isInterfaceDeclaration(member) || isTypeAliasDeclaration(member)
                            ? 'export '
                            : 'declare ';
                    return `${doc ? `${doc}\n` : ''}${prefix}${text}`;
                });
                group.body.unshift(...body);
                modules.set(id, group);
            }
            // Keep upstream line coordinates after removing ambient module blocks.
            const start = node.getStart(file);
            isolated =
                isolated.slice(0, start) +
                    raw.slice(start, node.end).replace(/[^\n]/g, '') +
                    isolated.slice(node.end);
        }
        else if (node.name.text === namespace &&
            node.body &&
            isModuleBlock(node.body)) {
            for (const member of node.body.statements) {
                if (isTypeAliasDeclaration(member) ||
                    isClassDeclaration(member) ||
                    isInterfaceDeclaration(member)) {
                    const name = member.name.text;
                    const params = member.typeParameters;
                    const generics = params?.length
                        ? `<${params.map((p) => p.getText(file)).join(', ')}>`
                        : '';
                    const args = params?.length
                        ? `<${params.map((p) => p.name.text).join(', ')}>`
                        : '';
                    types.add(`export type ${name}${generics} = Workers.${name}${args};`);
                }
                if (isFunctionDeclaration(member) || isClassDeclaration(member))
                    native.add(member.name.text);
                else if (isVariableStatement(member))
                    for (const d of member.declarationList.declarations)
                        native.add(d.name.getText(file));
                else if (!isTypeAliasDeclaration(member) &&
                    !isInterfaceDeclaration(member))
                    throw new Error(`Unsupported cloudflare:workers member at ${member.getStart(file)}`);
            }
        }
    }
    return { isolated, namespace, types, native, modules };
};
export const projectWorkerd = (api, profile) => {
    const { source, raw } = profile ? runtimeTypes(profile) : standardTypes();
    // The npm runtime generates this notice dynamically, including for CLI profiles.
    const noticeBlock = raw.match(/^\/\*![\s\S]*?\*\//)?.[0];
    if (!noticeBlock ||
        createHash('sha256').update(noticeBlock).digest('hex') !==
            '58a9a4260fc8cfb2a54876b8d2996c38bbe261e54486c77a3d8bf15efd119735')
        throw new Error(`Review the workerd declaration license for ${source}`);
    const { isolated, namespace, types, native, modules } = readWorkers(api, raw);
    if (!profile) {
        const reference = readWorkers(api, readFileSync(new URL('./index.d.ts', import.meta.resolve('@cloudflare/workers-types/package.json')), 'utf8'));
        for (const id of reference.modules.keys())
            if (!modules.has(id))
                throw new Error(`Review Workers module for the pinned date: ${id}`);
    }
    const runtime = inspect(profile ?? standard);
    const notice = profile ? 'LICENSES/workerd.txt' : 'dist/LICENSES/workerd.txt';
    using dir = mkdtempDisposableSync(join(tmpdir(), 'hostlib-cf-'));
    const root = join(dir.path, 'globals.d.ts');
    writeFileSync(root, isolated);
    const globals = projectAmbient(api, root, 'workerd/globals', source, 'ServiceWorkerGlobalScope', notice, new Set(runtime.bindings));
    for (const [file, text] of globals.support ?? [])
        writeFileSync(join(dir.path, file), text);
    writeFileSync(root, globals.text);
    const exports = [...native]
        .filter((name) => runtime.workers.includes(name))
        .sort();
    if (!exports.includes('WorkerEntrypoint'))
        throw new Error('Missing WorkerEntrypoint');
    // The globals file retains the original header. Extracted modules need
    // the same copyright notices when distributed separately.
    const moduleHeader = attribution(source, notice, raw.match(/^Copyright .+$/gm) ?? [], 'Apache-2.0');
    const text = [
        moduleHeader,
        `import type { Cloudflare, Rpc, ${namespace} as Workers } from '../globals.js';`,
        ...types,
        ...exports.map((name) => `export declare const ${name}: typeof Workers.${name};`),
        '',
    ].join('\n');
    const entries = [
        { path: 'workerd/cloudflare/workers', text, native: 'cloudflare:workers' },
    ];
    for (const [id, { body, refs }] of modules) {
        const assets = id === 'assets:*';
        const dependencies = globals.surface.types.filter((t) => refs.has(t));
        const path = assets
            ? 'workerd/assets'
            : `workerd/cloudflare/${id.slice('cloudflare:'.length)}`;
        entries.push({
            path,
            ...(!assets ? { native: id } : {}),
            text: [
                moduleHeader,
                ...(dependencies.length
                    ? [
                        `import type { ${dependencies.join(', ')} } from '${assets ? '.' : '..'}/globals.js';`,
                    ]
                    : []),
                ...(assets ? ['export interface AssetModule {', ...body, '}'] : body),
                '',
            ].join('\n'),
        });
    }
    mkdirSync(join(dir.path, 'cloudflare'));
    const files = entries.map((entry) => {
        const filename = join(dir.path, `${entry.path.slice('workerd/'.length)}.d.ts`);
        writeFileSync(filename, entry.text);
        return filename;
    });
    using program = api.createProgram([root, ...files], options);
    validate(program);
    const surfaces = analyze(program.getProject().checker, [
        {
            file: program.getSourceFile(root),
            ambient: true,
            path: globals.path,
            source,
            projection: globals.projection,
        },
        ...entries.map(({ path }, i) => ({
            file: program.getSourceFile(files[i]),
            ambient: false,
            path,
            source: `@hostlib/${path}.d.ts`,
        })),
    ]);
    const result = [
        globals,
        ...entries.map((entry) => ({
            ...entry,
            original: entry.text,
            surface: surfaces.get(entry.path),
        })),
    ];
    const input = join(dir.path, 'upstream.d.ts');
    writeFileSync(input, raw);
    using original = api.createProgram([input], options);
    validate(original);
    auditGlobals(original.getSourceFile(input), globals, new Set(runtime.bindings));
    auditWorker(original, result.slice(1), runtime.workers);
    return result;
};
export const verifyWorker = (dist, manifest, profile = standard) => {
    const modules = {
        'globals.js': readFileSync(join(dist, 'globals.js'), 'utf8'),
    };
    const expected = {};
    for (const [path, surface] of Object.entries(manifest)) {
        if (!path.startsWith('workerd/cloudflare/'))
            continue;
        const file = `${path.slice('workerd/'.length)}.js`;
        modules[file] = readFileSync(join(dist, file), 'utf8');
        expected[path.slice('workerd/cloudflare/'.length)] = surface.exports;
    }
    runWorker(`import { globals } from './globals.js';

export default {
  async test() {
    if (globals !== globalThis || typeof globals.fetch !== 'function')
      throw new Error('Wrong global scope');
    for (const [name,keys] of Object.entries(${JSON.stringify(expected)})) {
      const file='./cloudflare/'+name+'.js';
      let native;
      try {
        native = await import('cloudflare:'+name);
      } catch(error) {
        // The standalone binary may lack the hosted email service.
        if (name !== 'email' || !error.message.includes('cloudflare-internal:email')) throw error;
        try { await import(file); } catch (wrapped) {
          if (wrapped.message === error.message) continue;
          throw wrapped;
        }
        throw new Error('Expected the native email module failure');
      }
      const output = await import(file);
      if (Object.keys(output).length !== keys.length) throw new Error(name);
      for (const key of keys) {
        if (!(key in output) || !(key in native) || output[key] !== native[key])
          throw new Error('Invalid native export ' + name + '.' + key);
      }
    }
    const request = new globals.Request('https://example.test/path');
    if (await new globals.Response(request.url).text() !== request.url)
      throw new Error('Request/Response failed');
  }
};`, modules, profile);
};
