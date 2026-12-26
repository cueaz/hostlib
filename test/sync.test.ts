/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { it } from 'node:test';
import { pathToFileURL } from 'node:url';
import { repository } from './repository.ts';

it('checks staged changes independently of the working tree', {
  timeout: 30000,
}, () => {
  using repo = repository();
  const { write, git, run } = repo;
  const read = (file: string) => readFileSync(file, 'utf8');
  const validate = () => run('tools/release/validate.ts');
  for (const dir of [
    '.',
    'apps/cli',
    'packages/node',
    'packages/web',
    'packages/workerd',
  ])
    write(`${dir}/package.json`, read(`${dir}/package.json`));
  write('pnpm-workspace.yaml', read('pnpm-workspace.yaml'));
  git('add', '.');
  git('commit', '-qm', 'baseline');
  write('packages/node/lines/26/dist/globals.d.ts', 'generated');
  const root = JSON.parse(read('package.json'));
  root.devDependencies.node26 = 'catalog:';
  write('package.json', JSON.stringify(root));
  write(
    'packages/node/package.json',
    JSON.stringify({
      ...JSON.parse(read('packages/node/package.json')),
      version: '28.0.0',
    }),
  );
  write(
    'pnpm-workspace.yaml',
    read('pnpm-workspace.yaml').replace(
      /@types\/node': [\d.]+/,
      "@types/node': 28.0.0",
    ),
  );
  git('add', '.');
  validate();
  git('commit', '-qm', 'migration');
  for (const [path, data] of Object.entries({
    'tools/release/validate.ts': 'unexpected',
    'package.json': JSON.stringify({
      ...root,
      scripts: { preinstall: 'unexpected' },
    }),
    'packages/web/package.json': '{"version":"0.0.0"}',
    'pnpm-workspace.yaml': 'packages: []',
    'packages/node/lines/not-a-major/file': 'bad',
  })) {
    write(path, data);
    git('add', path);
    write(path, 'unrelated working copy');
    assert.throws(validate);
    git('restore', '--staged', path);
  }
  const file = 'packages/node/lines/26/dist/globals.d.ts';
  git('update-index', '--chmod=+x', file);
  assert.throws(validate);
  git('restore', '--staged', file);
  const blob = git('rev-parse', `HEAD:${file}`);
  git('update-index', '--cacheinfo', `120000,${blob},${file}`);
  assert.throws(validate);
});

it('matches the pinned workerd license and detects new notices', {
  timeout: 30000,
}, () => {
  using repo = repository();
  const { write, git, cwd } = repo;
  git('config', 'uploadpack.allowFilter', 'true');
  write('LICENSE', 'original');
  git('add', 'LICENSE');
  git('commit', '-qm', 'license');
  git('tag', 'v1.20261217.1');
  write('NOTICE', 'new');
  git('add', 'NOTICE');
  git('commit', '-qm', 'notice');
  git('tag', 'v1.20261217.2');
  const verify = (version: string) => {
    write('node_modules/workerd/package.json', JSON.stringify({ version }));
    execFileSync(
      process.execPath,
      [resolve('tools/release/workerd-license.ts')],
      {
        cwd,
        stdio: 'pipe',
        env: {
          ...process.env,
          GIT_ALLOW_PROTOCOL: 'file',
          GIT_CONFIG_COUNT: '1',
          GIT_CONFIG_KEY_0: `url.${pathToFileURL(cwd).href}.insteadOf`,
          GIT_CONFIG_VALUE_0: 'https://github.com/cloudflare/workerd.git',
        },
      },
    );
  };
  write('third_party/workerd/LICENSE', 'original');
  verify('1.20261217.1');
  write('third_party/workerd/LICENSE', 'changed');
  assert.throws(() => verify('1.20261217.1'));
  write('third_party/workerd/LICENSE', 'original');
  assert.throws(() => verify('1.20261217.2'));
  assert.throws(() => verify('invalid'));
});

it('records only validated index changes on an unchanged main branch', {
  timeout: 30000,
}, () => {
  using repo = repository();
  const { cwd, git, write } = repo;
  const tmp = resolve(cwd, '.git');
  const remote = resolve(tmp, 'remote.git');
  git('init', '--bare', '-q', remote);
  git('remote', 'add', 'origin', remote);
  for (const dir of [
    '.',
    'apps/cli',
    'packages/node',
    'packages/web',
    'packages/workerd',
  ])
    write(`${dir}/package.json`, readFileSync(`${dir}/package.json`, 'utf8'));
  write('pnpm-workspace.yaml', readFileSync('pnpm-workspace.yaml', 'utf8'));
  write('tools/release/validate.ts', 'trusted');
  git('add', '.');
  git('commit', '-qm', 'baseline');
  git('push', '-q', 'origin', 'HEAD:refs/heads/main');
  const base = git('rev-parse', 'HEAD');
  const env = {
    ...process.env,
    CHANGED: 'true',
    GITHUB_SHA: base,
    RUNNER_TEMP: tmp,
    GITHUB_OUTPUT: resolve(tmp, 'output'),
    HOSTLIB_CANDIDATES: resolve(tmp, 'candidates'),
    PLAN: '[]',
    GIT_ALLOW_PROTOCOL: 'file',
  };
  const script = (name: string, ...args: string[]) =>
    execFileSync(
      process.execPath,
      [resolve('tools/release', `${name}.ts`), ...args],
      { cwd, env, stdio: 'pipe' },
    );
  const record = () => script('record');
  const stage = (path: string, data: string) => {
    write(path, data);
    script('prepare', 'stage');
    git('restore', '--source=HEAD', '--staged', '--worktree', path);
  };
  write('.git/candidates/.keep', '');
  stage('tools/release/validate.ts', 'untrusted');
  assert.throws(record, /Unexpected synchronization path/);
  assert.strictEqual(
    readFileSync(resolve(cwd, 'tools/release/validate.ts'), 'utf8'),
    'trusted',
  );
  assert.strictEqual(git('rev-parse', 'HEAD'), base);
  git('restore', '--staged', 'tools/release/validate.ts');
  const file = 'packages/web/package.json';
  const text = readFileSync(file, 'utf8');
  stage(file, JSON.stringify({ ...JSON.parse(text), version: '8.0.0' }));
  record();
  const sha = git('rev-parse', 'HEAD');
  assert.notStrictEqual(sha, base);
  assert.strictEqual(
    git('ls-remote', 'origin', 'refs/heads/main'),
    `${sha}\trefs/heads/main`,
  );
  assert.strictEqual(readFileSync(resolve(cwd, file), 'utf8'), text);
  assert.strictEqual(JSON.parse(git('show', `HEAD:${file}`)).version, '8.0.0');
  assert.strictEqual(readFileSync(env.GITHUB_OUTPUT, 'utf8'), `sha=${sha}\n`);
  git('restore', '--worktree', file);
  git('checkout', '--detach', '-q', base);
  assert.throws(record, /Main moved/);
});
