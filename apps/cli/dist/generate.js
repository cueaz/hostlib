/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */
import { createHash } from 'node:crypto';
import { copyFileSync, cpSync, existsSync, lstatSync, mkdirSync, mkdtempDisposableSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync, } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { deployment } from './wrangler.js';
const marker = '.hostlib.sha256';
const json = (file, value) => writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
const digest = (dir) => {
    const hash = createHash('sha256');
    if (!lstatSync(dir).isDirectory())
        throw new Error(`Expected a directory: ${dir}`);
    for (const file of readdirSync(dir, {
        recursive: true,
        encoding: 'utf8',
    }).sort()) {
        const path = join(dir, file);
        const stat = lstatSync(path);
        if (!stat.isFile() && !stat.isDirectory())
            throw new Error(`Unexpected file: ${path}`);
        if (file === marker)
            continue;
        hash.update(JSON.stringify([
            file.replaceAll('\\', '/'),
            stat.isFile() ? stat.size : null,
        ]));
        if (stat.isFile())
            hash.update(readFileSync(path));
    }
    return hash.digest('hex');
};
const snapshot = (host, selector, dir) => {
    const web = host === 'web';
    const profile = selector ?? 'window';
    const name = `@hostlib/${host}`;
    const entry = web ? `globals/${profile}` : 'globals';
    if (web && !/^[a-z]+(-[a-z]+)*$/.test(profile))
        throw new Error('Invalid web profile');
    const project = createRequire(resolve('package.json'));
    if (!web && selector !== undefined && !/^\d+$/.test(selector))
        throw new Error(`Unsupported Node version: ${selector}`);
    let runtime;
    try {
        let module = name;
        if (!web && selector) {
            try {
                project.resolve(`hostlib-node${selector}/globals`);
                module = `hostlib-node${selector}`;
            }
            catch { }
        }
        runtime = project.resolve(`${module}/${entry}`);
    }
    catch (cause) {
        throw new Error(`Cannot resolve ${name}/${entry}. Install ${name} and check the selected profile.`, { cause });
    }
    const root = dirname(runtime);
    const pkg = JSON.parse(readFileSync(join(root, '../package.json'), 'utf8'));
    const versions = JSON.parse(readFileSync(join(root, 'versions.json'), 'utf8'));
    mkdirSync(dir);
    const license = join(root, '../LICENSE');
    copyFileSync(existsSync(license)
        ? license
        : new URL('../../../LICENSE', import.meta.url), join(dir, 'LICENSE'));
    const globals = {
        types: './dist/globals.d.ts',
        default: './dist/globals.js',
    };
    const dist = join(dir, 'dist');
    if (web) {
        const output = pkg.exports[`./${entry}`];
        if (!output)
            throw new Error(`Unknown web profile: ${profile}`);
        mkdirSync(join(dist, 'LICENSES'), { recursive: true });
        copyFileSync(join(root, '..', output.types), join(dist, 'globals.d.ts'));
        copyFileSync(join(root, 'environment.d.ts'), join(dist, 'environment.d.ts'));
        copyFileSync(runtime, join(dist, 'globals.js'));
        copyFileSync(join(root, 'LICENSES/dom.txt'), join(dist, 'LICENSES/dom.txt'));
        versions.profile = profile;
    }
    else {
        const major = versions.inputs['@types/node'].split('.')[0];
        const line = selector ?? major;
        if (line !== major ||
            pkg.name !== name ||
            !pkg.version.startsWith(`${major}.`))
            throw new Error(`Unsupported Node version: ${line}. Install @hostlib/node@${line}`);
        cpSync(root, dist, { recursive: true });
    }
    json(join(dist, 'versions.json'), versions);
    json(join(dir, 'package.json'), {
        name: `local-${host}-api`,
        private: true,
        type: 'module',
        license: pkg.license,
        exports: {
            './globals': globals,
            ...(web ? {} : { './_internal/*': null, './*': pkg.exports['./*'] }),
        },
    });
};
// Normalize project settings into the same strict parser used at the terminal.
const readConfig = () => {
    if (!existsSync('hostlib.json'))
        throw new Error('Choose node, web or workerd, or create hostlib.json');
    const config = JSON.parse(readFileSync('hostlib.json', 'utf8'));
    if (!config ||
        typeof config !== 'object' ||
        !('host' in config) ||
        typeof config.host !== 'string')
        throw new Error('Expected a host in hostlib.json');
    const args = [config.host];
    for (const [key, value] of Object.entries(config)) {
        if (key === 'host')
            continue;
        if (key === 'flags' &&
            Array.isArray(value) &&
            value.every((v) => typeof v === 'string')) {
            for (const flag of value)
                args.push(`--flag=${flag}`);
        }
        else if (key === 'experimental' && typeof value === 'boolean') {
            if (value)
                args.push('--experimental');
        }
        else if ((key === 'version' && Number.isSafeInteger(value)) ||
            (['profile', 'date', 'out', 'config', 'env'].includes(key) &&
                typeof value === 'string' &&
                value.length)) {
            args.push(`--${key}=${value}`);
        }
        else
            throw new Error(`Invalid hostlib.json setting: ${key}`);
    }
    return args;
};
export const generate = async (check, args, worker) => {
    if (!args.length)
        args = readConfig();
    const [host, ...rest] = args;
    if (host !== 'web' && host !== 'node' && host !== 'workerd')
        throw new Error('Expected node, web or workerd');
    const { values } = parseArgs({
        args: rest,
        options: {
            out: { type: 'string' },
            version: { type: 'string' },
            profile: { type: 'string' },
            date: { type: 'string' },
            config: { type: 'string' },
            env: { type: 'string' },
            flag: { type: 'string', multiple: true },
            experimental: { type: 'boolean' },
        },
    });
    const allowed = host === 'node'
        ? ['version']
        : host === 'web'
            ? ['profile']
            : ['date', 'flag', 'experimental', 'config', 'env'];
    for (const key of Object.keys(values))
        if (key !== 'out' && !allowed.includes(key))
            throw new Error(`Unexpected option --${key}`);
    if (values.out === '')
        throw new Error('Expected a nonempty output path');
    const output = resolve(values.out ?? `hostlib/${host}`);
    const parent = dirname(output);
    const previous = () => {
        if (existsSync(output)) {
            const path = join(output, marker);
            if (!lstatSync(output).isDirectory() ||
                !existsSync(path) ||
                !lstatSync(path).isFile())
                throw new Error(`Refusing unmanaged output: ${output}`);
            const existing = digest(output);
            if (readFileSync(path, 'utf8') !== `${existing}\n`)
                throw new Error(`Modified output: ${output}`);
            return existing;
        }
        return undefined;
    };
    const original = previous();
    if (!original && check)
        throw new Error(`Missing output: ${output}`);
    mkdirSync(parent, { recursive: true });
    using temp = mkdtempDisposableSync(join(parent, '.hostlib-'));
    const dir = join(temp.path, 'next');
    if (host === 'workerd') {
        if (values.experimental &&
            (values.env !== undefined || values.config !== undefined))
            throw new Error('Experimental profiles cannot use a deployment configuration');
        const config = values.experimental ||
            (values.date !== undefined &&
                values.config === undefined &&
                values.env === undefined)
            ? undefined
            : deployment(values.config, values.env);
        const date = values.date ??
            config?.date ??
            JSON.parse(readFileSync(new URL('./versions.json', import.meta.url), 'utf8'))['@hostlib/workerd'].inputs.compatibilityDate;
        if (values.experimental && values.date !== undefined)
            throw new Error('Choose --date or --experimental');
        await worker([
            ...(values.experimental ? ['--experimental'] : ['--date', date]),
            ...(values.flag ?? config?.flags ?? []).flatMap((flag) => [
                '--flag',
                flag,
            ]),
            '--out',
            dir,
        ]);
    }
    else
        snapshot(host, values.version ?? values.profile, dir);
    const hash = digest(dir);
    writeFileSync(join(dir, marker), `${hash}\n`);
    if (original !== previous())
        throw new Error('Output changed during generation');
    if (original === hash)
        return output;
    if (check)
        throw new Error(`Stale output: ${output}`);
    const backup = `${temp.path}.previous`;
    if (existsSync(output))
        renameSync(output, backup);
    try {
        renameSync(dir, output);
    }
    catch (error) {
        if (existsSync(backup))
            renameSync(backup, output);
        throw error;
    }
    if (original)
        rmSync(backup, { recursive: true });
    return output;
};
