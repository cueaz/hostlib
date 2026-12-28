/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { isInterfaceDeclaration } from 'typescript/ast/is';
import type { API } from 'typescript/sync';
import { generateDom, revision } from '../dom/generate.ts';
import { projectAmbient } from './ambient.ts';

const profiles = {
  window: ['dom', 'Window'],
  worker: ['webworker', 'DedicatedWorkerGlobalScope'],
  'dedicated-worker': ['dedicatedworker', 'DedicatedWorkerGlobalScope'],
  'shared-worker': ['sharedworker', 'SharedWorkerGlobalScope'],
  'service-worker': ['serviceworker', 'ServiceWorkerGlobalScope'],
  'audio-worklet': ['audioworklet', 'AudioWorkletGlobalScope'],
} as const;

export const discoverProfiles = (api: API, dir: string) => {
  const known = new Map<string, readonly [string, string]>(
    Object.entries(profiles).map(([name, [flavor, scope]]) => [
      flavor,
      [name, scope],
    ]),
  );
  const result = [];
  for (const file of readdirSync(dir).sort()) {
    if (
      !file.endsWith('.generated.d.ts') ||
      /\.(?:async)?iterable\.generated\.d\.ts$/.test(file)
    )
      continue;
    const flavor = file.slice(0, -'.generated.d.ts'.length);
    if (!/^[a-z][a-z0-9-]*$/.test(flavor))
      throw new Error(`Review Web flavor ${file}`);
    const configured = known.get(flavor);
    if (configured) {
      known.delete(flavor);
      result.push({ file, name: configured[0], scope: configured[1] });
      continue;
    }
    using parsed = api.createSourceFile(
      file,
      readFileSync(join(dir, file), 'utf8'),
    );
    const candidates = new Set(
      parsed.sourceFile.statements
        .filter(isInterfaceDeclaration)
        .map((s) => s.name.text)
        .filter(
          (name) =>
            name.toLowerCase() === `${flavor.replaceAll('-', '')}globalscope`,
        ),
    );
    const [scope] = candidates;
    if (!scope || candidates.size !== 1)
      throw new Error(`Review global scope for ${file}`);
    result.push({
      file,
      name: scope
        .slice(0, -'GlobalScope'.length)
        .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
        .toLowerCase(),
      scope,
    });
  }
  if (known.size)
    throw new Error(`Missing Web flavors: ${[...known.keys()].join(', ')}`);
  return result;
};

export const projectWeb = (api: API) => {
  using build = generateDom(api);
  return discoverProfiles(api, join(build.path, 'generated')).map(
    ({ file, name, scope }) => {
      return projectAmbient(
        api,
        join(build.path, 'generated', file),
        `web/globals/${name}`,
        `TypeScript-DOM-lib-generator@${revision}/${file}`,
        scope,
        'dist/LICENSES/dom.txt',
      );
    },
  );
};
