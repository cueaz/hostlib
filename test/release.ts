/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { deepStrictEqual, rejects } from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { publishArchive, type Release } from '../tools/release/publish.ts';

export const rehearse = async (dir: string, key: string) => {
  const file = join(dir, `${key}.tgz`);
  const bytes = readFileSync(file);
  const { name, version } = JSON.parse(
    execFileSync('tar', ['-xzOf', file, 'package/package.json'], {
      encoding: 'utf8',
    }),
  );
  const distTag = /^node\d+$/.test(key) ? `node-${key.slice(4)}` : 'latest';
  const item: Release = { key, name, version, distTag };
  const sha = 'a'.repeat(40);
  const calls: string[][] = [];
  const metadata = Buffer.from(
    JSON.stringify({
      dist: {
        integrity: `sha512-${createHash('sha512').update(bytes).digest('base64')}`,
      },
    }),
  );
  const services = {
    head: () => sha,
    get: async (url: string, wait = false) =>
      url.endsWith('.tgz') ? bytes : wait ? metadata : undefined,
    publish: (...args: string[]) => {
      calls.push(args);
    },
  };
  const run = (args = item, io = services, allowed = true) =>
    publishArchive(args, dir, 'cueaz/hostlib', sha, io, allowed);
  await rejects(run(item, { ...services, head: () => 'other' }), /Main moved/);
  await rejects(run({ ...item, distTag: 'bad' }));
  await rejects(run({ ...item, version: '0.0.0-invalid' }));
  await rejects(run({ ...item, key: '../cli' }));
  await rejects(run(item, services, false), /Missing bootstrap/);
  await rejects(
    run(item, {
      ...services,
      get: async () => {
        throw new Error('500');
      },
    }),
    /500/,
  );
  await rejects(
    run(item, {
      ...services,
      get: async () => Buffer.from('{"dist":{"integrity":"wrong"}}'),
    }),
  );
  await rejects(
    run(item, { ...services, get: async () => metadata }),
    /archive differs/,
  );
  deepStrictEqual(calls, []);
  await run();
  const existing = {
    ...services,
    get: async (url: string) => services.get(url, true),
  };
  await run(item, existing);
  await run(item, existing, false);
  deepStrictEqual(calls, [[file, distTag]]);
};

if (import.meta.main) {
  const dir = process.argv[2]!;
  const files = readdirSync(dir).filter((file) => file.endsWith('.tgz'));
  if (!files.length) throw new Error('Missing release archives');
  for (const file of files) await rehearse(dir, file.slice(0, -4));
}
