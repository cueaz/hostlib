/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';

import { type Schedule, selectLines } from './lifecycle.ts';

export const read = (path: string) => JSON.parse(readFileSync(path, 'utf8'));

export const write = (path: string, data: unknown) =>
  writeFileSync(path, `${JSON.stringify(data, null, 2)}\n`);

export const nodeVersions = 'packages/node/versions.json';
const catalog = 'pnpm-workspace.yaml';
const stable = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

export const compare = (a: string, b: string) => {
  if (!stable.test(a) || !stable.test(b))
    throw new Error('Expected stable versions');
  const [x = 0, y = 0, z = 0] = a.split('.').map(Number),
    [i = 0, j = 0, k = 0] = b.split('.').map(Number);
  return x - i || y - j || z - k;
};

const minimumAge = 48 * 3600_000;
type Metadata = {
  versions: Record<string, { deprecated?: string }>;
  time: Record<string, string>;
  'dist-tags': { latest: string };
};

export const candidates = (data: Metadata, now = Date.now()) => {
  const latest = data['dist-tags'].latest;
  if (!stable.test(latest) || !data.versions[latest])
    throw new Error('Invalid latest version');
  return Object.keys(data.versions)
    .filter(
      (v) =>
        stable.test(v) &&
        compare(v, latest) <= 0 &&
        !data.versions[v]?.deprecated &&
        Date.parse(data.time[v] ?? '') <= now - minimumAge,
    )
    .sort((a, b) => compare(b, a));
};

// Only idempotent metadata reads are retried. Invalid JSON and policy
// failures must surface immediately, without falling back to stale inputs.
export const metadata = async <T>(
  url: string | URL,
  request = fetch,
  wait: (ms: number) => Promise<void> = sleep,
): Promise<T> => {
  for (let attempt = 0; ; attempt++) {
    const delay = 1000 * 2 ** attempt;
    let response: Response;
    try {
      response = await request(url, {
        signal: AbortSignal.timeout(60000),
        redirect: 'error',
      });
    } catch (error) {
      if (
        attempt >= 3 ||
        !(
          error instanceof TypeError ||
          (error instanceof Error && error.name === 'TimeoutError')
        )
      )
        throw error;
      console.warn(`Retrying ${url} after network failure`);
      await wait(delay);
      continue;
    }
    if (response.ok) return (await response.json()) as T;
    await response.body?.cancel();
    const retry = Number(response.headers.get('retry-after') ?? 0) * 1000;
    if (
      attempt >= 3 ||
      ![408, 429, 500, 502, 503, 504].includes(response.status) ||
      !Number.isFinite(retry) ||
      retry > 60000
    )
      throw new Error(`HTTP ${response.status} for ${url}`);
    console.warn(`Retrying ${url} after HTTP ${response.status}`);
    await wait(Math.max(delay, retry));
  }
};

const releases = async (name: string) => {
  const data = await metadata<Metadata>(
    `https://registry.npmjs.org/${name.replace('/', '%2F')}`,
  );
  const versions = candidates(data);
  const latest = data['dist-tags'].latest;
  if (versions[0] !== latest)
    console.log(
      name,
      'latest',
      latest,
      'published',
      data.time[latest],
      'eligible',
      versions[0],
    );
  if (!versions.length) throw new Error(`No eligible release: ${name}`);
  return versions;
};

type GeneratorLock = { packages: Record<string, { version?: string }> };

// WebIDL is filtered by BCD and the generator's own overrides. Updating
// either side independently can produce dangling references or remove APIs.
export const webVersion = (
  name: string,
  versions: string[],
  lock: GeneratorLock,
) => {
  if (!versions.length) throw new Error(`No eligible release: ${name}`);
  if (!['@webref/idl', '@mdn/browser-compat-data'].includes(name))
    return versions[0]!;
  const version = lock.packages[`node_modules/${name}`]?.version;
  if (!version || !versions.includes(version))
    throw new Error(`Ineligible DOM generator input: ${name}@${version}`);
  if (version !== versions[0])
    console.log(
      name,
      'generator lock',
      version,
      'registry candidate',
      versions[0],
    );
  return version;
};

export const paired = (runtime: string[], types: string[]) => {
  const index = new Map(
    [...types].reverse().map((v) => [v.slice(v.indexOf('.')), v]),
  );
  for (const version of runtime) {
    const declarations = index.get(version.slice(version.indexOf('.')));
    if (declarations)
      return { workerd: version, '@cloudflare/workers-types': declarations };
  }
  throw new Error('No matching workerd and workers-types release');
};

// Only the flat, pinned default catalog is managed. The same key can occur
// in other pnpm sections, including allowBuilds.
export const catalogRow = (content: readonly string[], name: string) => {
  const labels = new Set([name, `'${name}'`, `"${name}"`]);
  let within = false;
  const matches: number[] = [];
  for (const [i, line] of content.entries()) {
    if (/^[^\s#]/.test(line)) within = line.trimEnd() === 'catalog:';
    const label = /^ {2}(\S+): /.exec(line)?.[1];
    if (within && label && labels.has(label)) matches.push(i);
  }
  if (matches.length !== 1)
    throw new Error(`Expected one catalog entry for ${name}`);
  return matches[0]!;
};

const nodeSchedule = () =>
  metadata<Schedule>(
    'https://raw.githubusercontent.com/nodejs/Release/main/schedule.json',
  );

export const update = async (
  host: string,
  lookup = releases,
  schedule = nodeSchedule,
  day = new Date().toISOString().slice(0, 10),
) => {
  const original = readFileSync(catalog, 'utf8');
  const content = original.split('\n');
  const row = (key: string) => catalogRow(content, key);
  const pin = (name: string, value: string, coupled = false) => {
    const index = row(name),
      line = content[index]!;
    const before = line.slice(line.indexOf(': ') + 2);
    const old = before.split('@').at(-1)!;
    if (coupled && compare(value, old) < 0)
      throw new Error(
        `Refusing upstream regression: ${name} ${old} -> ${value}`,
      );
    if (compare(value, old) <= 0) return;
    console.log(name, old, '->', value);
    content[index] = line.slice(0, -old.length) + value;
  };
  if (host === 'web') {
    const generator = '@typescript/dom-lib-generator';
    const cutoff = Date.now() - minimumAge;
    const url = new URL(
      'https://api.github.com/repos/microsoft/TypeScript-DOM-lib-generator/commits',
    );
    url.searchParams.set('sha', 'main');
    url.searchParams.set('until', new Date(cutoff).toISOString());
    url.searchParams.set('per_page', '1');
    const [candidate] =
      await metadata<
        {
          sha: string;
          commit: { committer: { date: string } };
        }[]
      >(url);
    if (
      !candidate ||
      !/^[a-f0-9]{40}$/.test(candidate.sha) ||
      !(Date.parse(candidate.commit.committer.date) <= cutoff)
    )
      throw new Error('Missing mature DOM generator revision');
    const revision = candidate.sha;
    const lock = await metadata<GeneratorLock>(
      `https://raw.githubusercontent.com/microsoft/TypeScript-DOM-lib-generator/${revision}/package-lock.json`,
    );
    const index = row(generator);
    content[index] = content[index]!.replace(/[a-f0-9]{40}$/, revision);
    for (const name of Object.keys(
      read('tools/dom/package.json').devDependencies,
    )) {
      if (name === generator) continue;
      pin(name, webVersion(name, await lookup(name), lock), true);
    }
  } else if (host === 'workerd') {
    const values = paired(
      await lookup('workerd'),
      await lookup('@cloudflare/workers-types'),
    );
    for (const [name, version] of Object.entries(values))
      pin(name, version, true);
  } else if (host === 'node') {
    const calendar = await schedule();
    const primary = read('packages/node/package.json');
    const major = primary.version.split('.')[0] as string;
    const older = read(nodeVersions);
    const previous: Record<string, string> = {
      ...older,
      [major]: primary.version,
    };
    const eligible = (await lookup('@types/node'))
      .filter((v) => stable.test(v))
      .sort((a, b) => compare(b, a));
    const { selected, retired } = selectLines(
      calendar,
      day,
      eligible,
      Object.keys(previous),
    );
    const next = selected.keys().next().value!;
    if (Number(next) < Number(major))
      throw new Error('Refusing Node primary regression');
    const root = read('package.json');
    const pins = new Map<string, string>();
    for (const line of Object.keys(previous)) {
      const key = line === major ? '@types/node' : `node${line}`;
      const value = content[row(key)]!.split(': ')[1]!.split('@').at(-1)!;
      if (!value.startsWith(`${line}.`))
        throw new Error(`Invalid Node pin for ${key}`);
      pins.set(line, value);
    }
    for (const line of retired) {
      console.log('Retiring Node', line);
      content.splice(row(`node${line}`), 1);
      delete root.devDependencies[`node${line}`];
      delete older[line];
    }
    for (const [line, version] of selected) {
      const old = pins.get(line);
      if (old && compare(version, old) < 0)
        throw new Error(`Refusing Node ${line} regression`);
      const initial = `${version.split('.').slice(0, 2).join('.')}.0`;
      if (line === next) {
        pin('@types/node', version, true);
        if (next !== major) primary.version = initial;
        continue;
      }
      const key = `node${line}`;
      if (!Object.hasOwn(older, line)) {
        older[line] = previous[line] ?? initial;
        root.devDependencies[key] = 'catalog:';
        content.splice(
          row('@types/node'),
          0,
          `  ${key}: npm:@types/node@${version}`,
        );
      } else pin(key, version, true);
    }
    if (content.join('\n') !== original) {
      write(nodeVersions, older);
      write('package.json', root);
      write('packages/node/package.json', primary);
    }
  } else throw new Error(`Invalid upstream ${host}`);
  const updated = content.join('\n');
  if (updated === original) return false;
  writeFileSync(catalog, updated);
  return true;
};
