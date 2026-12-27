/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */
import { copyFileSync, existsSync, mkdirSync, mkdtempDisposableSync, renameSync, writeFileSync, } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { API } from 'typescript/sync';
import { stageProjection } from './projection.js';
import { date, projectWorkerd, release, verifyWorker } from './workerd.js';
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
        compatibilityDate: values.date ?? date,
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
    mkdirSync(dir);
    const license = new URL('../../LICENSE', import.meta.url);
    copyFileSync(existsSync(license)
        ? license
        : new URL('../../../../LICENSE', import.meta.url), join(dir, 'LICENSE'));
    mkdirSync(join(dir, 'LICENSES'));
    copyFileSync(new URL('./LICENSES/workerd.txt', import.meta.url), join(dir, 'LICENSES/workerd.txt'));
    const json = (file, value) => writeFileSync(join(dir, file), `${JSON.stringify(value, null, 2)}\n`);
    json('package.json', {
        private: true,
        type: 'module',
        license: '(MIT AND Apache-2.0)',
    });
    json('versions.json', { workerd: release, ...profile });
    const { manifest, coverage } = stageProjection(api, temp.path, entries.map((entry) => {
        if (!entry.path.startsWith('workerd/'))
            throw new Error(`Invalid profile: ${entry.path}`);
        const base = `dist/${entry.path.slice('workerd/'.length)}`;
        return { entry, types: `${base}.d.ts`, js: `${base}.js` };
    }));
    json('coverage.json', coverage);
    verifyWorker(dir, manifest, profile);
    renameSync(dir, output);
    return output;
};
