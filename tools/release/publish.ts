/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

// This file runs by itself outside the checkout, pinned to the workflow SHA.
// The artifact supplies data only. Never resolve code or configuration from it.
import { deepStrictEqual, match, ok, strictEqual } from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

export type Release = {
  key: string;
  name: string;
  version: string;
  distTag: string;
};
export const validateRelease = ({ key, name, version, distTag }: Release) => {
  for (const value of [key, name, version, distTag])
    strictEqual(typeof value, 'string');
  match(version, /^\d+\.\d+\.\d+$/);
  match(key, /^(cli|unplugin|web|workerd|node\d*)$/);
  const line = version.split('.')[0];
  const maintenance = /^node\d+$/.test(key);
  if (maintenance) strictEqual(key, `node${line}`);
  strictEqual(distTag, maintenance ? `node-${line}` : 'latest');
  strictEqual(
    name,
    key === 'cli' ? 'hostlib' : `@hostlib/${maintenance ? 'node' : key}`,
  );
  return `${name.split('/').at(-1)}-v${version}`;
};
export const archiveUrl = (name: string, version: string) =>
  `https://registry.npmjs.org/${name}/-/${name.split('/').at(-1)}-${version}.tgz`;
export const registry = async (url: string, wait = false) => {
  const deadline = Date.now() + 600000;
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetch(url, {
        redirect: 'error',
        signal: AbortSignal.timeout(60000),
      });
      if (response.ok) return Buffer.from(await response.arrayBuffer());
      await response.body?.cancel();
      if (!wait && response.status === 404) return;
      throw new Error(`Registry returned ${response.status} for ${url}`);
    } catch (error) {
      if (!wait || Date.now() >= deadline) throw error;
      await sleep(Math.min(30000, 1000 * 2 ** attempt));
    }
  }
};
const gh = (...args: string[]) =>
  execFileSync('gh', ['api', ...args], { encoding: 'utf8' }).trim();
const main = (repo: string) =>
  gh(`repos/${repo}/git/ref/heads/main`, '--jq', '.object.sha');
const publish = (path: string, tag: string) =>
  execFileSync(
    'pnpm',
    ['publish', path, '--no-git-checks', '--access', 'public', '--tag', tag],
    { stdio: 'inherit' },
  );
type Services = {
  head: typeof main;
  get: typeof registry;
  publish: (file: string, tag: string) => void;
};

export const publishArchive = async (
  item: Release,
  dir: string,
  repo: string,
  sha: string,
  services: Services,
  allowPublish = true,
) => {
  validateRelease(item);
  match(sha, /^[0-9a-f]{40}$/);
  strictEqual(services.head(repo), sha, 'Main moved');
  const { key, name, version, distTag } = item;
  const path = join(dir, `${key}.tgz`);
  const data = readFileSync(path);
  const manifest = JSON.parse(
    execFileSync('tar', ['-xzOf', path, 'package/package.json'], {
      encoding: 'utf8',
    }),
  );
  strictEqual(manifest.name, name);
  strictEqual(manifest.version, version);
  ok(!('scripts' in manifest) && !manifest.private);
  deepStrictEqual(manifest.publishConfig, { access: 'public' });
  strictEqual(
    manifest.repository.directory,
    key === 'cli' ? 'apps/cli' : name.replace('@hostlib/', 'packages/'),
  );
  strictEqual(manifest.repository.url, `git+https://github.com/${repo}.git`);
  const base = `https://registry.npmjs.org/${name}/${version}`;
  let metadata = await services.get(`${base}?check=${Date.now()}`);
  if (!metadata) {
    ok(allowPublish, 'Missing bootstrap version');
    strictEqual(services.head(repo), sha, 'Main moved');
    services.publish(path, distTag);
    metadata = await services.get(`${base}?published=${Date.now()}`, true);
  }
  ok(metadata);
  const info = JSON.parse(metadata.toString());
  strictEqual(
    info.dist.integrity,
    `sha512-${createHash('sha512').update(data).digest('base64')}`,
  );
  const archive = await services.get(archiveUrl(name, version), true);
  ok(archive && data.equals(archive), 'Registry archive differs');
};

if (import.meta.main) {
  const env = process.env;
  const repo = env.GITHUB_REPOSITORY!;
  const sha = env.SHA!;
  match(sha, /^[0-9a-f]{40}$/);
  if (process.argv[2] === 'publish') {
    await publishArchive(
      JSON.parse(env.ITEM!),
      join(env.RUNNER_TEMP!, 'candidates'),
      repo,
      sha,
      { head: main, get: registry, publish },
    );
  } else if (process.argv[2] === 'finalize') {
    strictEqual(main(repo), sha, 'Main moved');
    const plan: (Release & { tag: string })[] = JSON.parse(env.PLAN!);
    for (const item of plan) strictEqual(item.tag, validateRelease(item));
    for (const { tag } of plan)
      gh(
        '--method',
        'POST',
        `repos/${repo}/releases`,
        '-f',
        `tag_name=${tag}`,
        '-f',
        `target_commitish=${sha}`,
        '-f',
        `name=${tag}`,
        '-F',
        'generate_release_notes=true',
      );
  } else throw new Error('Unknown release operation');
}
