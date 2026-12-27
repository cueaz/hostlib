/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

export type Schedule = Record<
  string,
  {
    alpha?: string;
    start: string;
    lts?: string;
    maintenance?: string;
    end: string;
  }
>;

const validDate = (date: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(date) &&
  Number.isFinite(Date.parse(date)) &&
  new Date(date).toISOString().startsWith(date);

export const phase = (calendar: Schedule, major: string, day: string) => {
  const row = calendar[`v${major}`];
  if (!row || !validDate(day))
    throw new Error(`Missing or invalid Node schedule for ${major}`);
  const transitions = [
    row.alpha,
    row.start,
    row.lts,
    row.maintenance,
    row.end,
  ].filter((v): v is string => v !== undefined);
  if (
    !row.start ||
    !row.end ||
    row.start >= row.end ||
    transitions.some(
      (v, i) => !validDate(v) || (i > 0 && v < transitions[i - 1]!),
    )
  )
    throw new Error(`Invalid Node schedule for ${major}`);
  if (day < row.start)
    return row.alpha && day >= row.alpha ? 'alpha' : 'future';
  if (day > row.end) return 'eol';
  if (row.maintenance && day >= row.maintenance) return 'maintenance';
  if (row.lts && day >= row.lts) return 'lts';
  return 'current';
};

export const supported = (calendar: Schedule, major: string, day: string) =>
  ['current', 'lts', 'maintenance'].includes(phase(calendar, major, day));

export const selectLines = (
  calendar: Schedule,
  day: string,
  versions: string[],
  installed: string[],
) => {
  const supportedLines = Object.keys(calendar)
    .filter((k) => /^v[1-9]\d*$/.test(k))
    .map((k) => k.slice(1))
    .filter((k) => supported(calendar, k, day))
    .sort((a, b) => Number(b) - Number(a));
  const retired = installed.filter((line) => {
    const status = phase(calendar, line, day);
    if (status === 'future' || status === 'alpha')
      throw new Error(
        `Unexpected pre-release schedule for installed Node ${line}`,
      );
    return status === 'eol';
  });
  const selected = new Map<string, string>();
  for (const line of supportedLines) {
    const version = versions.find((v) => v.startsWith(`${line}.`));
    console.log(
      'Node',
      line,
      phase(calendar, line, day),
      version ?? 'waiting for eligible declarations',
    );
    if (version) selected.set(line, version);
    else if (installed.includes(line))
      throw new Error(`No eligible types for supported Node ${line}`);
  }
  if (!selected.size) throw new Error('No supported Node release');
  return { selected, retired };
};
