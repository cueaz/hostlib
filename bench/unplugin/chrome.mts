/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import './workspace.mts';
import { strict as assert } from 'node:assert';
import { spawn } from 'node:child_process';
import { mkdtempDisposableSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const rows = JSON.parse(readFileSync('build.json', 'utf8'));
const results: Record<string, unknown>[] = [];
const { promise, resolve, reject } = Promise.withResolvers<void>();

let hits = 0,
  base = 0,
  first = 0;

const server = createServer((req, res) => {
  const url = new URL(req.url!, 'http://localhost');
  const [, id, file] = url.pathname.split('/');
  const row = rows[results.length];
  if (!id) return res.end(`<script>location.replace("/${row.id}/")</script>`);
  if (id !== row?.id) {
    res.writeHead(404);
    return res.end();
  }
  if (file.endsWith('.js') && /^[\w.-]+\.js$/.test(file)) {
    hits++;
    return res
      .setHeader('content-type', 'text/javascript')
      .end(readFileSync(`bundles/${id}/${file}`));
  }
  if (file === 'start') {
    base = hits;
    return res.end();
  }
  if (file === 'first') {
    first = hits - base;
    return res.end();
  }
  if (file === 'finish') {
    const values = JSON.parse(url.searchParams.get('data')!);
    try {
      assert.equal(
        values.length,
        ['single', 'unused'].includes(row.shape) ? 1 : 2,
      );
      for (const [i, v] of values.entries())
        assert.deepEqual(v, [
          i,
          true,
          'test',
          ...(row.shape === 'shared' ? [1] : []),
        ]);
    } catch (e) {
      reject(e);
      return res.end();
    }
    results.push({ ...row, base, first, second: hits - base - first });
    hits = 0;
    const next = rows[results.length];
    if (!next) resolve();
    return res.end(next ? `/${next.id}/` : '');
  }
  if (file === 'error') {
    reject(Error(`${id} ${url.search}`));
    return res.end();
  }
  res
    .setHeader('content-type', 'text/html')
    .end(`<title>test</title><script type="module">
 try {
 if(${['webpack', 'rspack'].includes(row.engine)}) await new Promise((done,fail)=>{const s=document.createElement('script');s.src='./main.js';s.onload=done;s.onerror=fail;document.head.append(s)})
 else await import('./main.js')
 await fetch('start')
 const values=[await globalThis.run(0)]
 await fetch('first')
 if(${!['single', 'unused'].includes(row.shape)})values.push(await globalThis.run(1))
 const next=await (await fetch('finish?data='+encodeURIComponent(JSON.stringify(values)))).text()
 if(next)location.replace(next)
 }catch(err){fetch('error?'+encodeURIComponent(err))}
 </script>`);
});
server.listen(0, '127.0.0.1', async () => {
  using profile = mkdtempDisposableSync(join(tmpdir(), 'hostlib-browser-'));
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const chrome = spawn(
    process.env.CHROME ?? 'google-chrome',
    [
      '--headless',
      '--disable-background-networking',
      '--no-first-run',
      `--user-data-dir=${profile.path}`,
      `http://127.0.0.1:${address.port}/`,
    ],
    { stdio: 'ignore' },
  );
  const closed = new Promise((r) => chrome.once('close', r));
  chrome.on('error', reject);
  const timer = setTimeout(
    () => reject(Error(`timeout ${rows[results.length].id}`)),
    90000,
  );
  try {
    await promise;
    writeFileSync('results.json', JSON.stringify(results));
    assert.equal(results.length, 160);
    const header = 'id,engine,shape,kind,chunks,raw,gzip,br,base,first,second';
    writeFileSync(
      'web.csv',
      `${[
        header,
        ...results.map((r) =>
          header
            .split(',')
            .map((k) => r[k])
            .join(','),
        ),
      ].join('\n')}\n`,
    );
    console.log('OK', results.length);
  } finally {
    clearTimeout(timer);
    chrome.kill();
    await closed;
    server.closeAllConnections();
    server.close();
  }
});
