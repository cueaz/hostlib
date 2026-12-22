/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { join } from 'node:path';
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

export const projectWeb = (api: API) => {
  using build = generateDom(api);
  return Object.entries(profiles).map(([name, [flavor, scope]]) => {
    const file = `${flavor}.generated.d.ts`;
    return projectAmbient(
      api,
      join(build.path, 'generated', file),
      `web/globals/${name}`,
      `TypeScript-DOM-lib-generator@${revision}/${file}`,
      scope,
      'dist/dom-LICENSE.txt',
    );
  });
};
