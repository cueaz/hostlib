/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import './workspace.mts';
import { deepStrictEqual, ok } from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempDisposableSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { build } from 'vite';

const compile = async (enabled: boolean) => {
  const plugins = enabled
    ? [(await import('@hostlib/unplugin/vite')).default()]
    : [];
  await build({
    root: resolve('app'),
    configFile: false,
    logLevel: 'error',
    base: './',
    plugins,
    build: {
      target: 'esnext',
      outDir: resolve(enabled ? 'on' : 'off'),
      emptyOutDir: true,
    },
  });
};

if (process.argv[2] === 'build') {
  await compile(process.argv[3] === 'on');
  process.exit(0);
}
const rows = ['pair,enabled,scenario,ms,requests'];

const variants = (i: number) => (i % 2 ? [true, false] : [false, true]);

for (const cold of [true, false]) {
  for (let i = -2; i < (cold ? 20 : 40); i++) {
    for (const enabled of variants(i)) {
      const start = performance.now();
      if (cold)
        execFileSync(process.execPath, [
          import.meta.filename,
          'build',
          enabled ? 'on' : 'off',
        ]);
      else await compile(enabled);
      if (i >= 0)
        rows.push(
          [
            i,
            +enabled,
            cold ? 'process' : 'rebuild',
            performance.now() - start,
            '',
          ].join(','),
        );
    }
  }
}
const { profiles } = JSON.parse(readFileSync('coverage.json', 'utf8'));

const apis = Object.entries(profiles).flatMap(([name, items]) =>
  Object.keys(items as object).map((api) => [name, api]),
);

const data = JSON.stringify(apis);
for (const dir of ['on', 'off']) writeFileSync(join(dir, 'apis.json'), data);
const matches = apis.filter(([, api]) =>
  api.toLowerCase().includes('abortsignal'),
);
ok(matches.length > 0);
const counts = new Map<string, number>();
for (const [name] of matches) counts.set(name, (counts.get(name) ?? 0) + 1);
const expected = [
  matches.map(([name, api]) => `${api} — ${name}`),
  Array.from(counts, ([name, n]) => `${name} (${n})`),
];

const runs = [0, 40].flatMap((delay) =>
  Array.from({ length: 32 }, (_, i) =>
    variants(i).map((enabled) => ({ delay, enabled, pair: i - 2 })),
  ).flat(),
);

let index = 0;
let requests = 0;
const done = Promise.withResolvers<void>();

const server = createServer((req, res) => {
  const path = new URL(req.url!, 'http://localhost').pathname;
  const run = runs[index];
  if (!run || !path.startsWith(`/${index}/`)) {
    res.writeHead(404);
    return res.end();
  }
  const { delay, enabled, pair } = run;
  const file = path.slice(path.indexOf('/', 1) + 1);
  const dir = enabled ? 'on' : 'off';
  res.setHeader('Cache-Control', 'no-store');
  if (file === 'apis.json') return res.end(data);
  if (/^assets\/[\w.-]+\.js$/.test(file)) {
    requests++;
    const js = readFileSync(join(dir, file));
    res.setHeader('Content-Type', 'text/javascript');
    if (delay) return setTimeout(() => res.end(js), delay);
    return res.end(js);
  }
  if (file === 'ready') {
    requests = 0;
    return res.end();
  }
  if (file === 'record') {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
    });
    req.on('end', () => {
      try {
        const { view, ms, items } = JSON.parse(body);
        deepStrictEqual(items, expected[view]);
        if (pair >= 0)
          rows.push(
            [
              pair,
              +enabled,
              `${view ? 'profiles' : 'search'}-${delay}`,
              ms,
              requests,
            ].join(','),
          );
        requests = 0;
        if (view === 1) index++;
        res.end(index < runs.length ? `/${index}/` : '');
        if (index === runs.length) done.resolve();
      } catch (error) {
        done.reject(error);
      }
    });
    return;
  }
  if (file) {
    res.writeHead(404);
    return res.end();
  }
  res.setHeader('Content-Type', 'text/html').end(
    readFileSync(join(dir, 'index.html'), 'utf8') +
      `
 <script>
 window.addEventListener('load',async()=>{
 const list=document.querySelector('ol')
 while(document.querySelector('button').disabled)await new Promise(r=>setTimeout(r,1))
 await fetch('ready')
 for(const [view,button] of [...document.querySelectorAll('button')].entries()){
 const painted=new Promise(resolve=>{
 const observer=new MutationObserver(()=>{observer.disconnect();resolve(performance.now())})
 observer.observe(list,{childList:true})
 })
 const start=performance.now()
 button.click()
 const ms=(await painted)-start
 const items=Array.from(list.children,x=>x.textContent)
 const next=await (await fetch('record',{method:'POST',body:JSON.stringify({view,ms,items})})).text()
 if(view && next)location.replace(next)
 }
 })
 </script>`,
  );
});

using profile = mkdtempDisposableSync(join(tmpdir(), 'hostlib-chrome-'));
server.listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const address = server.address();
ok(address && typeof address !== 'string');
const browser = spawn(
  process.env.CHROME ?? 'google-chrome',
  [
    '--headless',
    '--disable-background-networking',
    '--no-first-run',
    `--user-data-dir=${profile.path}`,
    `http://127.0.0.1:${address.port}/0/`,
  ],
  { stdio: 'ignore' },
);
browser.on('error', done.reject);
const exit = new Promise((r) => browser.on('close', r));

const timer = setTimeout(
  () => done.reject(Error(`Timed out on navigation ${index}`)),
  120000,
);
try {
  await done.promise;
  writeFileSync('application.csv', `${rows.join('\n')}\n`);
  console.log(apis.length, 'APIs', index, 'navigations');
} finally {
  clearTimeout(timer);
  browser.kill();
  await exit;
  server.closeAllConnections();
  server.close();
}
