/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { webSurface } from './surface.ts';

const lib = dirname(fileURLToPath(import.meta.resolve('typescript')));
const dist = fileURLToPath(new URL('../dist/', import.meta.url));
const manifest = {};
const runtime = 'export const globals = globalThis;\n';

function emit(path, declarations, js, surface) {
  const target = join(dist, path);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(`${target}.d.ts`, declarations);
  writeFileSync(`${target}.js`, js);
  manifest[path] = surface;
}

for (const [profile, file] of [
  ['window', 'lib.dom.d.ts'],
  ['worker', 'lib.webworker.d.ts'],
]) {
  const { declarations, ...surface } = webSurface(
    file,
    readFileSync(join(lib, file), 'utf8'),
  );
  emit(`web/${profile}`, declarations, runtime, {
    source: `typescript@${ts.version}/lib/${file}`,
    ...surface,
  });
}
for (const file of ['LICENSE.txt', 'ThirdPartyNoticeText.txt']) {
  copyFileSync(join(lib, '..', file), join(dist, `typescript-${file}`));
}

// The Node prototype covers selected access paths. Keep its declarations
// independent of the consumer's @types/node and share the Buffer symbol.
for (const [path, surface] of Object.entries({
  'node/globals': { globals: ['Buffer', 'process'], types: ['Buffer'] },
  'node/buffer': { exports: ['Buffer'], types: ['Buffer'] },
  'node/fs/promises': { exports: ['readFile'], types: [] },
})) {
  const declarations = readFileSync(
    new URL(`./${path}.d.ts`, import.meta.url),
    'utf8',
  );
  const js = surface.exports
    ? `export { ${surface.exports.join(', ')} } from '${path.replace('node/', 'node:')}';\n`
    : runtime;
  emit(path, declarations, js, {
    source: 'hostlib curated subset (Node 24)',
    ...surface,
  });
}
writeFileSync(
  join(dist, 'manifest.json'),
  `${JSON.stringify(manifest, null, 2)}\n`,
);
