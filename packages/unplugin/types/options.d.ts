/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

export interface Options {
  /** Opt out of rewriting files that use aliases or custom resolution. */
  include?: (id: string, specifier: string) => boolean;
  /** Report eligible imports without rewriting them. */
  dryRun?: boolean;
  onDecision?: (event: {
    id: string;
    specifier: string;
    reason: 'unsupported' | 'excluded' | 'runtime' | 'eligible' | 'rewritten';
  }) => void;
}
