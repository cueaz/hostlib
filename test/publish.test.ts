/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempDisposableSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { it } from 'node:test';
import { rehearse } from './release.ts';

it('checks the publication boundary before writing to the registry', {
  timeout: 30000,
}, async () => {
  using dir = mkdtempDisposableSync(join(tmpdir(), 'hostlib-publish-'));
  const cwd = dir.path;
  mkdirSync(join(cwd, 'package'));
  const pack = (extra: object) => {
    writeFileSync(
      join(cwd, 'package/package.json'),
      JSON.stringify({
        name: '@hostlib/node',
        version: '24.0.0',
        repository: {
          url: 'git+https://github.com/cueaz/hostlib.git',
          directory: 'packages/node',
        },
        publishConfig: { access: 'public' },
        ...extra,
      }),
    );
    execFileSync('tar', ['-czf', 'node24.tgz', 'package'], { cwd });
  };
  pack({});
  await rehearse(cwd, 'node24');
  for (const extra of [
    { scripts: { preinstall: 'unexpected' } },
    { private: true },
    { publishConfig: { access: 'public', registry: 'other' } },
    { repository: { directory: 'other' } },
    { version: '22.0.0' },
  ]) {
    pack(extra);
    await assert.rejects(rehearse(cwd, 'node24'));
  }
});
