/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */
import { copyFileSync, existsSync, mkdirSync, mkdtempDisposableSync, renameSync, writeFileSync, } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { API } from 'typescript/sync';
import { runtimeModule } from './runtime.js';
import { projectWorkerd, release, standard, verifyWorker } from './workerd.js';
export const generateProfile = (args) => {
    const { values } = parseArgs({
        args,
        options: {
            date: { type: 'string' },
            flag: { type: 'string', multiple: true },
            experimental: { type: 'boolean' },
            out: { type: 'string' },
        },
    });
    if (!values.out ||
        (!values.date && !values.experimental) ||
        (values.date && values.experimental))
        throw new Error('Specify --out and either --date or --experimental');
    const profile = {
        compatibilityDate: values.date ?? standard.compatibilityDate,
        compatibilityFlags: values.flag ?? [],
        experimental: !!values.experimental,
    };
    const output = resolve(values.out);
    if (existsSync(output))
        throw new Error(`Refusing to replace ${output}`);
    using api = new API();
    const entries = projectWorkerd(api, profile);
    mkdirSync(dirname(output), { recursive: true });
    using temp = mkdtempDisposableSync(join(dirname(output), '.profile-'));
    const dir = join(temp.path, 'dist');
    mkdirSync(join(dir, 'cloudflare'), { recursive: true });
    const manifest = Object.fromEntries(entries.map((e) => [e.path, e.surface]));
    for (const entry of entries) {
        const base = join(dir, entry.path.slice('workerd/'.length));
        writeFileSync(`${base}.d.ts`, entry.text);
        writeFileSync(`${base}.js`, runtimeModule(entry));
    }
    for (const name of ['LICENSE', 'workerd-LICENSE.txt'])
        copyFileSync(new URL(name === 'LICENSE' ? '../../LICENSE' : name, import.meta.url), join(dir, name));
    const json = (file, value) => writeFileSync(join(dir, file), `${JSON.stringify(value, null, 2)}\n`);
    json('package.json', { private: true, type: 'module' });
    json('versions.json', { workerd: release, ...profile });
    json('coverage.json', {
        schema: 1,
        profiles: Object.fromEntries(entries.map((e) => [e.path, e.inventory])),
    });
    verifyWorker(dir, manifest, profile);
    renameSync(dir, output);
    return output;
};
