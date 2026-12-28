/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  appendFileSync,
  closeSync,
  openSync,
  readdirSync,
  readFileSync,
  readSync,
  writeFileSync,
} from 'node:fs';
import { join, relative, sep } from 'node:path';
import { dependencies, type Manifest } from './dependencies.ts';

const read = (path: string) => readFileSync(path, 'utf8');

const summary = (message: string) => {
  console.log(message);
  if (process.env.GITHUB_STEP_SUMMARY)
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${message}\n\n`);
};

// Parse only canonical pnpm v9 packages sections (including the package manager).
// Snapshot keys contain peer contexts, not additional releases.
export const inventory = (lock: string) => {
  const items = new Map<string, string>();
  for (const doc of lock.split(/^---$/m)) {
    if (!doc.trim()) continue;
    if (!/^lockfileVersion: '9.0'$/m.test(doc))
      throw new Error('Unsupported lockfile format');
    const section = doc.split(/^packages:$/m)[1]?.split(/^snapshots:$/m)[0];
    if (!section) throw new Error('Missing lockfile inventory');
    for (const entry of section
      .trimEnd()
      .split(/\n {2}(?=\S)/)
      .slice(1)) {
      const id = /^'?([^'\s]+)'?:\n/.exec(entry)?.[1];
      const digest = /\bintegrity: (sha512-[a-zA-Z0-9+/]{86}==)[,}]/.exec(
        entry,
      )?.[1];
      if (!id || !digest || items.has(id))
        throw new Error(
          `Missing or duplicate pinned integrity: ${entry.slice(0, 80)}`,
        );
      if (
        id === 'undici-types@6.21.0' &&
        digest !==
          'sha512-iwDZqg0QAGrg9Rav5H4n0M64c3mkR59cJ6wQp+7C4nI0gsmExaedaYLNO44eT4AtBBwjbTiGPMlt2Md0T9H9JQ=='
      )
        throw new Error('Untrusted Node 22 declaration archive');
      items.set(id, digest);
    }
  }
  if (!items.size) throw new Error('Empty lockfile');
  return items;
};

export const changes = (
  previous: Map<string, string>,
  current: Map<string, string>,
) => {
  const lines: string[] = [];
  for (const [id, digest] of current) {
    if (previous.has(id) && previous.get(id) !== digest)
      throw new Error(`Integrity changed for ${id}`);
    if (!previous.has(id)) lines.push(`+ ${id}`);
  }
  for (const id of previous.keys()) if (!current.has(id)) lines.push(`- ${id}`);
  return lines.sort();
};

const trustedNative = [
  [/^@biomejs\/cli-[\w-]+$/, /^biome(?:\.exe)?$/],
  [/^@typescript\/typescript-[\w-]+$/, /^lib\/tsc(?:\.exe)?$/],
  [/^@cloudflare\/workerd-[\w-]+$/, /^bin\/workerd(?:\.exe)?$/],
] as const;

const header = Buffer.alloc(4);

const native = (path: string) => {
  if (/\.(?:node|dylib|so|wasm|dll|exe)$/i.test(path)) return true;
  const fd = openSync(path, 'r');
  try {
    if (readSync(fd, header, 0, 4, 0) !== 4) return false;
    return /^(?:7f454c46|4d5a|0061736d|feedfac[ef]|c[ef]faedfe|cafebabe)/.test(
      header.toString('hex'),
    );
  } finally {
    closeSync(fd);
  }
};

const files = (dir: string) =>
  readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile())
    .map((f) => join(f.parentPath, f.name))
    .sort();

export const inspect = (root: string, pkg: Manifest) => {
  const risks: string[] = [];
  for (const stage of ['preinstall', 'install', 'postinstall', 'prepare']) {
    const command = pkg.scripts?.[stage];
    if (!command) continue;
    if (
      pkg.name !== 'workerd' ||
      stage !== 'postinstall' ||
      command !== 'node install.js'
    )
      throw new Error(`Review lifecycle script: ${pkg.name} ${stage}`);
    risks.push(`${pkg.name} ${stage} (disabled)`);
  }
  for (const file of files(root)) {
    const path = relative(root, file).split(sep).join('/');
    if (path !== 'binding.gyp' && !native(file)) continue;
    if (
      !trustedNative.some(
        ([name, allowed]) => name.test(pkg.name) && allowed.test(path),
      )
    )
      throw new Error(`Review native dependency: ${pkg.name}/${path}`);
    risks.push(`${pkg.name}/${path}`);
  }
  return risks;
};

const installedPackages = () => {
  const installed = new Map<string, Manifest>();
  for (const dir of ['.', 'tools/dom', 'apps/cli', 'packages/unplugin']) {
    const pkg = JSON.parse(read(join(dir, 'package.json')));
    const names = Object.keys({
      ...pkg.devDependencies,
      ...pkg.dependencies,
      ...pkg.peerDependencies,
    }).filter((name) => !name.startsWith('@hostlib/'));
    for (const [path, data] of dependencies(dir, names))
      installed.set(path, data);
  }
  return installed;
};

export const audit = (base?: string) => {
  const current = inventory(read('pnpm-lock.yaml'));
  if (base && base !== '0'.repeat(40)) {
    if (!/^[a-f0-9]{40}$/.test(base)) throw new Error('Invalid baseline');
    const old = execFileSync('git', ['show', `${base}:pnpm-lock.yaml`], {
      encoding: 'utf8',
      maxBuffer: 32 * 1024 * 1024,
    });
    const diff = changes(inventory(old), current);
    summary(
      `### Locked dependencies (including transitive and optional)\n\n${diff.length ? `\x60\x60\x60diff\n${diff.join('\n')}\n\x60\x60\x60` : 'No changes'}`,
    );
  }
  const installed = installedPackages();
  const risks = Array.from(installed).flatMap(([path, pkg]) =>
    inspect(path, pkg),
  );
  summary(
    `### Installed native binaries and hooks\n\n${risks
      .sort()
      .map((r) => `- ${r}`)
      .join('\n')}`,
  );
};

export const evidence = (dir: string) => {
  const hash = (file: string) =>
    createHash('sha256').update(readFileSync(file)).digest('hex');
  const entries = (paths: string[]) =>
    Object.fromEntries(
      paths.sort().map((file) => [file.split(sep).join('/'), hash(file)]),
    );
  const upstream: Record<string, string> = {};
  for (const [root, pkg] of installedPackages()) {
    const digest = createHash('sha256');
    for (const file of files(root)) {
      digest
        .update(relative(root, file).split(sep).join('/'))
        .update('\0')
        .update(hash(file));
    }
    const id = `${pkg.name}@${pkg.version}`;
    const value = digest.digest('hex');
    if (upstream[id] && upstream[id] !== value)
      throw new Error(`Conflicting installed contents for ${id}`);
    upstream[id] = value;
  }
  const outputs = [
    'apps/cli/dist',
    'packages/unplugin/dist',
    'packages/web/dist',
    'packages/workerd/dist',
    'packages/node/dist',
    'packages/node/lines',
  ].flatMap(files);
  const inputs = [
    'package.json',
    'pnpm-workspace.yaml',
    'pnpm-lock.yaml',
    '.pnpmfile.mjs',
    'tools/dom/package.json',
    'packages/unplugin/package.json',
    'packages/unplugin/tsconfig.json',
    ...files('packages/unplugin/src'),
    ...files('packages/unplugin/types'),
    ...files('tools/generator'),
    'tools/dom/generate.ts',
    'tools/dom/sandbox.ts',
    'tools/dependencies.ts',
    'packages/node/versions.json',
    ...['apps/cli', 'packages/node', 'packages/web', 'packages/workerd'].map(
      (d) => `${d}/package.json`,
    ),
  ];
  const archives = Object.fromEntries(
    readdirSync(dir)
      .sort()
      .filter((f) => f.endsWith('.tgz'))
      .map((f) => [f, hash(join(dir, f))]),
  );
  writeFileSync(
    join(dir, 'sha256.json'),
    `${JSON.stringify({ inputs: entries(inputs), upstream: Object.fromEntries(Object.entries(upstream).sort()), outputs: entries(outputs), archives }, null, 2)}\n`,
  );
};

if (import.meta.main) {
  if (process.argv[2] === 'evidence') evidence(process.argv[3]!);
  else audit(process.env.BASE);
}
