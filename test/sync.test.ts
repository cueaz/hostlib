/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync } from 'node:fs';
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
    'packages/unplugin',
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
  for (const path of [
    'apps/cli/package.json',
    'packages/web/package.json',
    'packages/unplugin/package.json',
  ]) {
    write(
      path,
      JSON.stringify({ ...JSON.parse(read(path)), version: '1.0.0' }),
    );
    git('add', path);
    assert.throws(validate, /explicit manifest change/);
    git('restore', '--staged', '--worktree', path);
  }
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
  for (const dir of [
    '.',
    'apps/cli',
    'packages/node',
    'packages/web',
    'packages/workerd',
    'packages/unplugin',
  ])
    write(`${dir}/package.json`, readFileSync(`${dir}/package.json`, 'utf8'));
  write('pnpm-workspace.yaml', readFileSync('pnpm-workspace.yaml', 'utf8'));
  write('tools/release/validate.ts', 'trusted');
  git('add', '.');
  git('commit', '-qm', 'baseline');

  const base = git('rev-parse', 'HEAD');
  const env = {
    ...process.env,
    CHANGED: 'true',
    GITHUB_SHA: base,
    GITHUB_REF: 'refs/heads/main',
    GITHUB_REPOSITORY: 'test/repo',
    GITHUB_EVENT_NAME: 'push',
    GH_TOKEN: 'fixture',
    ATTEST: 'false',
    RESPONSE: '',
    TREE: '',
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
  // Simulate only the GitHub transport. Exercise real git apply, validation,
  // tree creation, binary encoding and output handling in the child process.
  const mock = resolve(tmp, 'github.mjs');
  write(
    '.git/github.mjs',
    `
    import assert from 'node:assert/strict';
    import { writeFileSync } from 'node:fs';
    globalThis.fetch = async (url, options) => {
      assert.equal(url, 'https://api.github.com/graphql');
      assert.equal(options.redirect, 'error');
      assert.equal(options.headers.authorization,'Bearer fixture');
      const {query,variables} = JSON.parse(options.body);
      writeFileSync('.git/request',options.body,{flag:'wx'});
      const {RESPONSE:mode,GITHUB_SHA:base,TREE:tree} = process.env;
      if(query.startsWith('query Head'))
        return Response.json({data:{repository:{ref:{target:{oid: mode==='moved'?'x':base}}}}});
      const signature = {isValid:true, state:'VALID', wasSignedByGitHub:true};
      const commit = {oid:'b'.repeat(40),tree:{oid:tree},parents:{nodes:[{oid:base}]},signature};
      if(mode==='unsigned') commit.signature=null;
      if(mode==='foreign') signature.wasSignedByGitHub=false;
      if(mode==='invalid') signature.isValid=false;
      if(mode==='wrong-tree') commit.tree.oid='bad';
      if(mode==='wrong-parent') commit.parents.nodes[0].oid='bad';
      if(mode==='http') return new Response('',{status:403});
      return Response.json({data:{createCommitOnBranch:{commit}},
        errors:mode==='moved'?[{type:'STALE_DATA'}]:[]});
    };
  `,
  );
  const record = () =>
    execFileSync(
      process.execPath,
      ['--import', mock, resolve('tools/release/record.ts')],
      { cwd, env, stdio: 'pipe' },
    );
  const request = resolve(tmp, 'request');
  const discard = () => {
    rmSync(request, { force: true });
    rmSync(env.GITHUB_OUTPUT, { force: true });
    git('restore', '--staged', '.');
  };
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
  assert.ok(!existsSync(request));
  const file = 'packages/web/package.json';
  const text = readFileSync(file, 'utf8');
  const candidate = `${JSON.stringify({ ...JSON.parse(text), version: '0.8.0' })}\n`;
  const old = 'packages/web/dist/old.js';
  const next = 'packages/web/dist/new.js';
  write(old, 'old');
  git('add', old);
  git('commit', '-qm', 'previous output');
  env.GITHUB_SHA = git('rev-parse', 'HEAD');
  rmSync(resolve(cwd, old));
  write(file, candidate);
  write(next, 'export {};\n');
  script('prepare', 'stage');
  env.TREE = git('write-tree');
  git('restore', '--staged', '.');
  git('restore', old, file);
  write(next, 'untrusted working copy');
  record();
  const {
    variables: { input },
  } = JSON.parse(readFileSync(request, 'utf8'));
  assert.deepEqual(input, {
    branch: { repositoryNameWithOwner: 'test/repo', branchName: 'main' },
    expectedHeadOid: env.GITHUB_SHA,
    message: { headline: 'fix: synchronize verified host contracts' },
    fileChanges: {
      additions: [
        {
          path: next,
          contents: Buffer.from('export {};\n').toString('base64'),
        },
        { path: file, contents: Buffer.from(candidate).toString('base64') },
      ],
      deletions: [{ path: old }],
    },
  });
  assert.equal(git('rev-parse', 'HEAD'), env.GITHUB_SHA);
  assert.equal(readFileSync(resolve(cwd, file), 'utf8'), text);
  assert.equal(
    readFileSync(env.GITHUB_OUTPUT, 'utf8'),
    `sha=${'b'.repeat(40)}\n`,
  );
  discard();
  for (const mode of [
    'unsigned',
    'foreign',
    'invalid',
    'moved',
    'wrong-tree',
    'wrong-parent',
    'http',
  ]) {
    env.RESPONSE = mode;
    assert.throws(record);
    assert.ok(existsSync(request));
    assert.ok(!existsSync(env.GITHUB_OUTPUT));
    discard();
  }
  env.CHANGED = 'false';
  env.RESPONSE = 'moved';
  assert.throws(record, /Main moved/);
  discard();
  env.RESPONSE = '';
  record();
  assert.equal(
    readFileSync(env.GITHUB_OUTPUT, 'utf8'),
    `sha=${env.GITHUB_SHA}\n`,
  );
  discard();
  env.ATTEST = 'true';
  assert.throws(record, /workflow_dispatch/);
  env.GITHUB_EVENT_NAME = 'workflow_dispatch';
  env.TREE = git('rev-parse', 'HEAD^{tree}');
  record();
  assert.deepEqual(
    JSON.parse(readFileSync(request, 'utf8')).variables.input.fileChanges,
    {
      additions: [
        {
          path: 'package.json',
          contents: readFileSync('package.json').toString('base64'),
        },
      ],
      deletions: [],
    },
  );
});
