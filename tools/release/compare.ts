/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { readFileSync } from 'node:fs';
import type { Inventory, RecordItem } from '../generator/inventory.ts';

const readSnapshot = (file: string | URL) => {
  const data: { schema: number; profiles: Record<string, Inventory> } =
    JSON.parse(readFileSync(file, 'utf8'));
  if (
    data.schema !== 1 ||
    !data.profiles ||
    Array.isArray(data.profiles) ||
    typeof data.profiles !== 'object'
  )
    throw new Error('Unsupported coverage snapshot');
  const records = new Map<string, RecordItem>();
  for (const [path, items] of Object.entries(data.profiles)) {
    for (const [key, item] of Object.entries(items)) {
      if (
        !['emitted', 'aliased', 'transformed', 'excluded'].includes(
          item.status,
        ) ||
        !/^[a-f0-9]{64}$/.test(item.signature)
      )
        throw new Error(`Invalid coverage record ${key}`);
      records.set(`${path}#${key}`, item);
    }
  }
  if (!records.size) throw new Error('Empty snapshot');
  return records;
};
const snapshot = new URL('../../apps/cli/dist/coverage.json', import.meta.url);
const compare = (
  before: Map<string, RecordItem>,
  after: Map<string, RecordItem>,
) => {
  const changes: {
    added: string[];
    removed: string[];
    changed: string[];
    exclusions: {
      key: string;
      from: string | undefined;
      to: string | undefined;
    }[];
  } = { added: [], removed: [], changed: [], exclusions: [] };
  for (const key of [...new Set([...before.keys(), ...after.keys()])].sort()) {
    const a = before.get(key);
    const b = after.get(key);
    if (
      a?.status === b?.status &&
      a?.signature === b?.signature &&
      a?.reason === b?.reason
    )
      continue;
    if (a?.status === 'excluded' || b?.status === 'excluded') {
      changes.exclusions.push({ key, from: a?.reason, to: b?.reason });
      if (!a || !b || a.status === b.status) continue;
    }
    if (!a || a.status === 'excluded') changes.added.push(key);
    else if (!b || b.status === 'excluded') changes.removed.push(key);
    else changes.changed.push(key);
  }
  return changes;
};

const [before, after] = process.argv.slice(2);
if (!before) throw new Error('Expected a coverage snapshot');
console.log(
  JSON.stringify(
    compare(readSnapshot(before), readSnapshot(after ?? snapshot)),
    null,
    2,
  ),
);
