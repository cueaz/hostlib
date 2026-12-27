/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { deepStrictEqual, match, ok, strictEqual } from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { join } from 'node:path';
import { validateIndex } from './validate.ts';

const git = (...args: string[]) =>
  execFileSync('git', args, { encoding: 'utf8' }).trim();

const mutation = `
  mutation Record($input: CreateCommitOnBranchInput!) {
    createCommitOnBranch(input: $input) {
      commit {
        oid
        tree { oid }
        parents(first: 2) { nodes { oid } }
        signature { isValid wasSignedByGitHub state }
      }
    }
  }`;

type Commit = {
  oid: string;
  tree: { oid: string };
  parents: { nodes: { oid: string }[] };
  signature: {
    isValid: boolean;
    wasSignedByGitHub: boolean;
    state: string;
  } | null;
};

const github = async <T>(query: string, variables: object): Promise<T> => {
  const token = process.env.GH_TOKEN;
  ok(token, 'Missing job token');
  // Do not follow redirects, log payloads, or retry a mutation after a timeout.
  const response = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(120000),
    headers: {
      authorization: `Bearer ${token}`,
      'content-type': 'application/json',
      'user-agent': 'hostlib-release',
    },
    body: JSON.stringify({ query, variables }),
  });
  if (!response.ok) throw new Error(`GitHub HTTP ${response.status}`);
  const result = (await response.json()) as {
    data?: T;
    errors?: { type?: string; message?: string }[];
  };
  if (result.errors?.length || !result.data) {
    const error = result.errors?.[0];
    const reason = error?.message
      ?.replaceAll(token, '[redacted]')
      .replace(/[\r\n]/g, ' ')
      .replace(/[\w+/=]{64,}/g, '[redacted]')
      .slice(0, 240);
    throw new Error(
      `GitHub rejected request: ${error?.type ?? 'GraphQL'} ${reason ?? ''}`,
    );
  }
  return result.data;
};

const record = async () => {
  const env = process.env;
  const base = git('rev-parse', 'HEAD');
  strictEqual(base, env.GITHUB_SHA);
  strictEqual(env.GITHUB_REF, 'refs/heads/main');
  const repo = env.GITHUB_REPOSITORY!;
  match(repo, /^[\w.-]+\/[\w.-]+$/);
  const attest = env.ATTEST === 'true';
  if (attest) {
    strictEqual(env.GITHUB_EVENT_NAME, 'workflow_dispatch');
    strictEqual(env.CHANGED, 'false');
  }
  if (env.CHANGED === 'false' && !attest) {
    // A publication retry must never create a second commit.
    const [owner, name] = repo.split('/');
    const data = await github<{
      repository: { ref: { target: { oid: string } } };
    }>(
      'query Head($owner:String!, $name:String!) { repository(owner:$owner, name:$name) { ref(qualifiedName:"refs/heads/main") { target { oid } } } }',
      { owner, name },
    );
    strictEqual(data.repository.ref.target.oid, base, 'Main moved');
    return base;
  }
  strictEqual(
    git('write-tree'),
    git('rev-parse', 'HEAD^{tree}'),
    'Dirty index',
  );
  if (!attest) {
    strictEqual(env.CHANGED, 'true');
    git('apply', '--cached', join(env.RUNNER_TEMP!, 'candidates/sync.patch'));
  }
  const changes = validateIndex();
  strictEqual(
    changes.length === 0,
    attest,
    'Unexpected empty or modified index',
  );
  const tree = git('write-tree');
  // Exercise the same blob upload path without changing any bytes. The
  // returned tree must still match the tested commit exactly.
  if (attest) changes.push({ path: 'package.json', deleted: false });
  const additions: { path: string; contents: string }[] = [];
  const deletions: { path: string }[] = [];
  for (const { path, deleted } of changes) {
    if (deleted) deletions.push({ path });
    else {
      // Read the validated tree, never the checkout or the artifact's files.
      const blob = execFileSync(
        'git',
        ['cat-file', 'blob', `${tree}:${path}`],
        { maxBuffer: 100 * 1024 * 1024 },
      );
      additions.push({ path, contents: blob.toString('base64') });
    }
  }
  const input = {
    branch: { repositoryNameWithOwner: repo, branchName: 'main' },
    expectedHeadOid: base,
    message: {
      headline: attest
        ? 'chore: attest verified host contracts'
        : 'fix: synchronize verified host contracts',
    },
    fileChanges: { additions, deletions },
  };
  const data = await github<{ createCommitOnBranch: { commit: Commit } }>(
    mutation,
    { input },
  );
  const { commit } = data.createCommitOnBranch;
  match(commit.oid, /^[0-9a-f]{40}$/);
  deepStrictEqual(commit.parents.nodes, [{ oid: base }]);
  strictEqual(
    commit.tree.oid,
    tree,
    'GitHub tree differs from validated index',
  );
  strictEqual(commit.signature?.isValid, true, 'Invalid commit signature');
  strictEqual(commit.signature.wasSignedByGitHub, true);
  strictEqual(commit.signature.state, 'VALID');
  return commit.oid;
};

if (import.meta.main) {
  const sha = await record();
  appendFileSync(process.env.GITHUB_OUTPUT!, `sha=${sha}\n`);
}
