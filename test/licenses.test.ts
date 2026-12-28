/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { upstream } from '../tools/dom/generate.ts';
import { lineSource, lines } from '../tools/generator/node.ts';
import { current } from '../tools/generator/node-source.ts';

// Reviewed bytes, independent of the regenerated files in a sync commit.
const approved = {
  node: 'c2cfccb812fe482101a8f04597dfc5a9991a6b2748266c47ac91b6a5aae15383',
  'node-docs':
    'f73bee223f8085be5e6a051b5b00eb49a1ee0df771179fe7c73658dc6f4561bd',
  undici: 'a6db8096b2707bc0102d256917d4d33f298ba36d8c3f25de067a2b5bb379db27',
  dom: 'a5e9f9b1575301c7a7a03508fdaa2e05a918cc17fd21c6e898096a96d6a34f61',
  workerd: '0d542e0c8804e39aa7f37eb00da5a762149dc682d7829451287e11b938e94594',
};

const checkText = (file: string, name: keyof typeof approved) => {
  const digest = createHash('sha256').update(readFileSync(file)).digest('hex');
  assert.strictEqual(
    digest,
    approved[name],
    `Review changed license text in ${file}`,
  );
};

const checkPackage = (root: string, license: string, files: string[]) => {
  const path = join(root, 'package.json');
  assert.strictEqual(
    JSON.parse(readFileSync(path, 'utf8')).license,
    license,
    path,
  );
  assert.deepStrictEqual(
    readdirSync(root)
      .filter((name) =>
        /^(?:licen[cs]e|notice|copying|copyright|third[-_]?party)/i.test(name),
      )
      .sort(),
    files,
    root,
  );
};

it('requires review of upstream license changes and additional notices', () => {
  for (const { node, undici } of [current, ...lines.map(lineSource)]) {
    checkPackage(node.root, 'MIT', ['LICENSE']);
    checkPackage(undici.root, 'MIT', ['LICENSE']);
  }
  checkPackage(upstream, 'Apache-2.0', ['LICENSE.txt']);
  for (const [name, license] of [
    ['workerd', 'Apache-2.0'],
    ['@cloudflare/workers-types', 'MIT OR Apache-2.0'],
  ] as const)
    checkPackage(
      dirname(fileURLToPath(import.meta.resolve(`${name}/package.json`))),
      license,
      [],
    );
  checkText('third_party/workerd/LICENSE', 'workerd');
});

it('ships reviewed upstream texts on every release line and in the CLI', () => {
  for (const base of [
    'packages/node',
    ...lines.map((line) => `packages/node/lines/${line}`),
  ])
    for (const name of ['node', 'node-docs', 'undici'] as const)
      checkText(`${base}/dist/LICENSES/${name}.txt`, name);
  checkText('packages/web/dist/LICENSES/dom.txt', 'dom');
  checkText('packages/workerd/dist/LICENSES/workerd.txt', 'workerd');
  checkText('apps/cli/dist/profile/LICENSES/workerd.txt', 'workerd');
});
