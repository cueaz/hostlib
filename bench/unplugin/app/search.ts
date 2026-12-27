/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { globals as page } from '@hostlib/web/globals/window';
import type { Entry } from './main.ts';

export const render = (entries: Entry[]) => {
  const list = page.document.createDocumentFragment();
  for (const [profile, api] of entries) {
    const item = page.document.createElement('li');
    item.textContent = `${api} — ${profile}`;
    list.append(item);
  }
  return list;
};
