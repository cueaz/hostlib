/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import type { Globals } from '@hostlib/web/globals/window';

const page = globalThis as Globals;

export type Entry = [string, string];
const entries: Entry[] = await page
  .fetch('./apis.json')
  .then((response) => response.json());

const input = page.document.querySelector('input')!;
const output = page.document.querySelector('ol')!;
let generation = 0;
for (const button of page.document.querySelectorAll('button')) {
  button.onclick = async () => {
    const request = ++generation;
    const term = input.value.toLowerCase();
    const { render } =
      button.id === 'search'
        ? await import('./search.ts')
        : await import('./profiles.ts');
    if (request !== generation) return;
    output.replaceChildren(
      render(entries.filter(([, api]) => api.toLowerCase().includes(term))),
    );
    output.dataset.view = button.id;
  };
  button.disabled = false;
}
