/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { execFileSync } from 'node:child_process';
import { bump, packages } from './plan.ts';
import { catalogRow, compare, nodeVersions, read, write } from './upstream.ts';

type Change = 'major' | 'minor' | 'patch';
const git = (...args: string[]) =>
  execFileSync('git', args, { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });

export const classify = (messages: string[]): Change | undefined => {
  let result: Change | undefined;
  for (const message of messages) {
    if (/^(?:[a-z]+(?:\([^\n]+\))?!: |BREAKING[ -]CHANGE: )/m.test(message))
      return 'major';
    const type = /^([a-z]+)(?:\([^\n]+\))?: /.exec(message)?.[1];
    if (type === 'feat') result = 'minor';
    if (type === 'fix' || type === 'perf' || type === 'revert')
      result ??= 'patch';
  }
  return result;
};

// Only compare shipped code with the last published tree. Reverting a whole
// series, changing tests, or rebuilding a sibling must not produce a release.
export const changedSince = (dir: string, tag: string) => {
  git('merge-base', '--is-ancestor', tag, 'HEAD');
  const paths = [
    `${dir}/package.json`,
    ...(dir === 'packages/unplugin'
      ? [`${dir}/src`, `${dir}/types`, `${dir}/tsconfig.json`]
      : [`${dir}/dist`]),
    `:(exclude)${dir}/dist/coverage.json`,
  ];
  if (!git('diff', '--name-only', tag, 'HEAD', '--', ...paths)) return;
  return classify(
    git('log', '--format=%B%x00', '--no-merges', `${tag}..HEAD`, '--', ...paths)
      .split('\0')
      .map((m) => m.trim()),
  );
};

export const authoredVersion = (
  key: string,
  version: string,
  change: Change,
) => {
  compare(version, version);
  const aligned = key === 'workerd' || key.startsWith('node');
  if (change === 'major') {
    if (aligned)
      throw new Error(
        `Review breaking change to ${key} and set its release version explicitly`,
      );
    return `${Number(version.split('.')[0]) + 1}.0.0`;
  }
  return bump(version, !aligned && change === 'minor');
};

export const authored = (tags: Set<string>) => {
  const updates = new Map<string, string>();
  const lines = read(nodeVersions);
  for (const [key, dir] of packages()) {
    const { name, version } = read(`${dir}/package.json`);
    const tag = `${name.split('/').at(-1)}-v${version}`;
    if (!tags.has(tag)) continue;
    let change = changedSince(dir, tag);
    if (key === 'unplugin' && !change) {
      const pins = (ref: string) => {
        const catalog = git('show', `${ref}:pnpm-workspace.yaml`).split('\n');
        const pkg = JSON.parse(git('show', `${ref}:${dir}/package.json`));
        return Object.keys(pkg.dependencies)
          .sort()
          .map((name) => catalog[catalogRow(catalog, name)])
          .join('\n');
      };
      if (pins(tag) !== pins('HEAD')) change = 'patch';
    }
    if (change) updates.set(key, authoredVersion(key, version, change));
  }
  if (!updates.size) return false;
  // The CLI ships the version index of every host.
  if (
    !updates.has('cli') &&
    [...updates.keys()].some((key) => key !== 'unplugin')
  )
    updates.set('cli', bump(read('apps/cli/package.json').version, false));
  for (const [key, dir] of packages()) {
    const version = updates.get(key);
    if (!version) continue;
    if (/^node\d+$/.test(key)) lines[key.slice(4)] = version;
    else {
      const file = `${dir}/package.json`;
      write(file, { ...read(file), version });
    }
  }
  write(nodeVersions, lines);
  execFileSync('pnpm', ['build'], { stdio: 'inherit' });
  return true;
};
