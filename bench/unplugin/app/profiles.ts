/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { globals as page } from '@hostlib/web/globals/window';
import type { Entry } from './main.ts';

export const render = (entries: Entry[]) => {
  const counts = new Map<string, number>();
  for (const [profile] of entries)
    counts.set(profile, (counts.get(profile) ?? 0) + 1);
  const list = page.document.createDocumentFragment();
  for (const [profile, count] of counts) {
    const item = page.document.createElement('li');
    item.textContent = `${profile} (${count})`;
    list.append(item);
  }
  return list;
};
