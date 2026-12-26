/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { ok, strictEqual } from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  archiveUrl,
  type Release,
  registry,
  validateRelease,
} from './publish.ts';

const env = process.env;
const plan: (Release & { bootstrap: boolean })[] = JSON.parse(env.PLAN!);
for (const item of plan) validateRelease(item);
const initial = plan.filter((item) => item.bootstrap);
const dir = env.HOSTLIB_CANDIDATES!;
switch (process.argv[2]) {
  case 'ready': {
    let ready = true;
    for (const item of initial) {
      if (
        !(await registry(
          `https://registry.npmjs.org/${item.name}/${item.version}-rc.0`,
        ))
      )
        ready = false;
    }
    appendFileSync(env.GITHUB_OUTPUT!, `ready=${ready}\n`);
    break;
  }
  case 'stage': {
    if (initial.length) {
      execFileSync(process.execPath, ['tools/release/bootstrap.ts', dir], {
        stdio: 'inherit',
      });
      if (env.READY === 'true')
        for (const item of initial) {
          const archive = await registry(
            archiveUrl(item.name, `${item.version}-rc.0`),
            true,
          );
          ok(
            archive &&
              readFileSync(join(dir, 'bootstrap', `${item.key}.tgz`)).equals(
                archive,
              ),
            `Bootstrap mismatch for ${item.key}`,
          );
        }
    }
    execFileSync('git', ['add', '-A']);
    if (env.CHANGED === 'true') {
      const patch = execFileSync('git', ['diff', '--cached', '--binary'], {
        maxBuffer: 256 * 1024 * 1024,
      });
      ok(patch.length);
      writeFileSync(join(dir, 'sync.patch'), patch);
    } else {
      strictEqual(env.CHANGED, 'false');
      execFileSync('git', ['diff', '--cached', '--exit-code', '--stat'], {
        stdio: 'inherit',
      });
    }
    break;
  }
  default:
    throw new Error('Expected ready or stage');
}
