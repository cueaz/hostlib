/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

export const deployment = (file?: string, env?: string) => {
  const files =
    file === undefined
      ? ['wrangler.json', 'wrangler.jsonc', 'wrangler.toml'].filter((path) =>
          existsSync(path),
        )
      : [file];
  if (files.length > 1)
    throw new Error(
      'Multiple Wrangler configurations. Choose one with --config.',
    );
  const [config] = files;
  if (!config && file === undefined && env === undefined) return;
  if (!config || !existsSync(config))
    throw new Error('Missing Wrangler configuration');
  const project = createRequire(resolve('package.json'));
  let wrangler: string;
  try {
    wrangler = project.resolve('wrangler');
  } catch (cause) {
    throw new Error(
      'Install wrangler in your project to read its compatibility settings.',
      { cause },
    );
  }
  const { unstable_readConfig: read } = project(wrangler);
  if (typeof read !== 'function')
    throw new Error('Unsupported Wrangler configuration API');
  const { compatibility_date: date, compatibility_flags: flags } = read(
    { config, env },
    { hideWarnings: true },
  );
  if (
    typeof date !== 'string' ||
    !Array.isArray(flags) ||
    !flags.every((flag) => typeof flag === 'string')
  )
    throw new Error('Expected a Wrangler compatibility_date and string flags');
  return { date, flags: flags as string[] };
};
