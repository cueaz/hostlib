/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  copyFileSync,
  mkdirSync,
  mkdtempDisposableSync,
  readdirSync,
  readFileSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

// Test the same archive that will enter the release matrix. The consumer
// links locked dependencies locally so the test can run without network access.
using consumer = mkdtempDisposableSync(join(tmpdir(), 'hostlib-plugin-'));
const cwd = consumer.path;
execFileSync(
  'pnpm',
  ['--filter', '@hostlib/unplugin', 'pack', '--pack-destination', cwd],
  { stdio: 'inherit' },
);
const [archive] = readdirSync(cwd).filter((name) => name.endsWith('.tgz'));
assert.ok(archive);
const dir = join(cwd, 'node_modules/@hostlib/unplugin');
mkdirSync(dir, { recursive: true });
execFileSync('tar', [
  '-xzf',
  join(cwd, archive),
  '--strip-components=1',
  '-C',
  dir,
]);
const manifest = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
assert.equal(manifest.name, '@hostlib/unplugin');
assert.equal(manifest.scripts, undefined);
assert.equal(manifest.devDependencies, undefined);
assert.deepEqual(readdirSync(dir).sort(), [
  'LICENSE',
  'README.md',
  'dist',
  'package.json',
  'types',
]);
for (const [name, version] of Object.entries(manifest.dependencies)) {
  const dep = resolve('packages/unplugin/node_modules', name);
  assert.equal(
    JSON.parse(readFileSync(join(dep, 'package.json'), 'utf8')).version,
    version,
  );
}
symlinkSync(
  resolve('packages/unplugin/node_modules'),
  join(dir, 'node_modules'),
  'junction',
);
symlinkSync(resolve('packages/web'), join(dir, '../web'), 'junction');
const adapters = [
  'bun',
  'esbuild',
  'rolldown',
  'rollup',
  'rspack',
  'vite',
  'webpack',
];
assert.deepEqual(
  Object.keys(manifest.exports).sort(),
  adapters.map((name) => `./${name}`),
);
for (const entry of Object.values(manifest.exports) as {
  types: string;
  default: string;
}[]) {
  for (const file of [entry.types, entry.default])
    assert.ok(readFileSync(join(dir, file)).length);
}
writeFileSync(
  join(cwd, 'consumer.mjs'),
  `
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
for(const adapter of ${JSON.stringify(adapters)}){
 const {default:factory}=await import('@hostlib/unplugin/'+adapter);
 if(adapter==='bun'){assert.throws(()=>factory(),ReferenceError);continue;}
 const plugin=factory();
 assert.ok(plugin);
 if(adapter==='rollup'){
  const {code}=plugin.transform("import {globals} from '@hostlib/web/globals/window'",fileURLToPath(import.meta.url));
  assert.match(code,/virtual-hostlib-/);
 }
}
`,
);
execFileSync(process.execPath, ['consumer.mjs'], { cwd, stdio: 'inherit' });
if (process.env.HOSTLIB_CANDIDATES) {
  const dest = process.env.HOSTLIB_CANDIDATES;
  mkdirSync(dest, { recursive: true });
  copyFileSync(join(cwd, archive), join(dest, 'unplugin.tgz'));
}
