/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { execFileSync } from 'node:child_process';
import {
  cpSync,
  mkdtempDisposableSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const upstream = fileURLToPath(
  new URL('./node_modules/@typescript/dom-lib-generator/', import.meta.url),
);
const local = fileURLToPath(new URL('./', import.meta.url));

const pin = /TypeScript-DOM-lib-generator\/tar\.gz\/([a-f0-9]{40})/.exec(
  readFileSync(new URL('../../pnpm-workspace.yaml', import.meta.url), 'utf8'),
);
if (!pin) throw new Error('Missing DOM generator revision');
export const revision = pin[1]!;
export const generateDom = () => {
  const build = mkdtempDisposableSync(join(local, '.build-'));
  try {
    for (const dir of ['src', 'inputfiles'])
      cpSync(join(upstream, dir), join(build.path, dir), { recursive: true });
    const script = join(build.path, 'src/build.ts');
    const source = readFileSync(script, 'utf8');
    const start =
      '    emitFlavor(webidl, new Set(knownTypes.Worker), {\n      name: "webworker",';
    if (source.split(start).length !== 2)
      throw new Error('Review upstream Worker flavor registration');
    writeFileSync(
      script,
      source.replace(
        start,
        `    await emitFlavor(webidl, new Set(knownTypes.Worker), {
      name: "dedicatedworker",
      global: ["DedicatedWorker", "Worker"],
      outputFolder,
      compilerBehavior,
    });
${start}`,
      ),
    );
    execFileSync(process.execPath, [script], {
      cwd: build.path,
      stdio: 'inherit',
    });
    return build;
  } catch (error) {
    build.remove();
    throw error;
  }
};
