/**
 * @license
 * Copyright 2026-present cueaz
 * SPDX-License-Identifier: MIT
 */

import { deepStrictEqual, match, ok, throws } from 'node:assert';
import { execFileSync } from 'node:child_process';
import {
  copyFileSync,
  mkdirSync,
  mkdtempDisposableSync,
  readdirSync,
  readFileSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { hostNames } from '../tools/generator/hosts.ts';
import { lines, maintenance } from '../tools/generator/node.ts';
import { verifyWorker } from '../tools/generator/workerd.ts';
import { verifyNodePackage } from './node-modules.ts';

const directory = (name: string) =>
  name === 'cli' ? 'apps/cli' : `packages/${name}`;
const packages = [...hostNames, 'cli'];
const publishedFiles = (name: string) =>
  files(`${directory(name)}/dist`).filter(
    (path) => path !== 'apps/cli/dist/coverage.json',
  );
const packageName = (name: string) =>
  name === 'cli' ? 'hostlib' : `@hostlib/${name}`;
const files = (dir: string) =>
  readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((file) => file.isFile())
    .map((file) => join(file.parentPath, file.name))
    .sort();
const snapshot = () =>
  new Map(
    packages.flatMap(publishedFiles).map((file) => [file, readFileSync(file)]),
  );
const compare = (baseline: Map<string, Buffer>) => {
  const current = snapshot();
  deepStrictEqual([...current.keys()], [...baseline.keys()]);
  for (const [file, contents] of current)
    ok(contents.equals(baseline.get(file)!), `Unstable output: ${file}`);
};
const build = () =>
  execFileSync(process.execPath, ['tools/generator/index.ts'], {
    stdio: 'inherit',
  });
build();
const baseline = snapshot();
build();
compare(baseline);

using consumer = mkdtempDisposableSync(join(tmpdir(), 'hostlib-consumer-'));
const cwd = consumer.path;
const installed = (name: string) =>
  join(cwd, 'node_modules', packageName(name));
for (const name of packages) {
  execFileSync(
    'pnpm',
    ['--filter', packageName(name), 'pack', '--pack-destination', cwd],
    { stdio: 'inherit' },
  );
}
compare(baseline);
const older = new Map<string, string>();
for (const line of lines) {
  const base = resolve('packages/node/lines', String(line));
  execFileSync('pnpm', ['pack', '--pack-destination', cwd], {
    cwd: base,
    stdio: 'inherit',
  });
  older.set(`hostlib-node-${maintenance[line]}.tgz`, `hostlib-node${line}`);
}

writeFileSync(join(cwd, 'package.json'), '{"private":true,"type":"module"}');
const archives = readdirSync(cwd)
  .filter((file) => file.endsWith('.tgz') && !older.has(file))
  .map((file) => join(cwd, file));
deepStrictEqual(archives.length, packages.length);
const env = { ...process.env };
delete env.npm_config_manage_package_manager_versions;
execFileSync(
  'npm',
  [
    'install',
    '--offline',
    '--ignore-scripts',
    '--no-audit',
    '--no-fund',
    '--cache',
    join(cwd, 'cache'),
    ...archives,
  ],
  { cwd, env, stdio: 'inherit' },
);
for (const [tarball, alias] of older) {
  const dir = join(cwd, 'node_modules', alias);
  mkdirSync(dir);
  execFileSync('tar', [
    '-xzf',
    join(cwd, tarball),
    '--strip-components=1',
    '-C',
    dir,
  ]);
  const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
  const line = pkg.version.split('.')[0];
  deepStrictEqual(pkg.name, '@hostlib/node');
  deepStrictEqual(pkg.version, maintenance[line]);
  ok(!pkg.scripts);
  const expected = resolve('packages/node/lines', line);
  deepStrictEqual(
    files(dir).map((f) => f.slice(dir.length)),
    files(expected).map((f) => f.slice(expected.length)),
  );
  deepStrictEqual(
    pkg,
    JSON.parse(readFileSync(join(expected, 'package.json'), 'utf8')),
  );
  for (const path of files(expected))
    if (path !== join(expected, 'package.json'))
      deepStrictEqual(
        readFileSync(path),
        readFileSync(join(dir, path.slice(expected.length))),
      );
}
for (const name of packages) {
  const dir = installed(name);
  const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
  deepStrictEqual(pkg.name, packageName(name));
  deepStrictEqual(
    pkg.license,
    name === 'node' || name === 'cli' ? 'MIT' : '(MIT AND Apache-2.0)',
  );
  for (const key of ['scripts', 'dependencies', 'devDependencies'])
    ok(!Object.hasOwn(pkg, key), `${name} leaked ${key}`);
  deepStrictEqual(readFileSync(join(dir, 'LICENSE')), readFileSync('LICENSE'));
  if (name !== 'cli') {
    const versions = JSON.parse(
      readFileSync(join(dir, 'dist/versions.json'), 'utf8'),
    );
    deepStrictEqual(versions.version, pkg.version);
    const index = JSON.parse(
      readFileSync(join(installed('cli'), 'dist/versions.json'), 'utf8'),
    );
    deepStrictEqual(index[pkg.name], versions);
  }
  const expected = [
    'LICENSE',
    'README.md',
    'package.json',
    ...publishedFiles(name).map((file) =>
      file.slice(`${directory(name)}/`.length),
    ),
  ];
  deepStrictEqual(
    files(dir).map((file) => file.slice(dir.length + 1)),
    expected.sort(),
  );
}

for (const [path, bytes] of baseline) {
  const [, name, ...parts] = path.split('/');
  const target = join(installed(name!), ...parts);
  ok(
    readFileSync(target).equals(bytes),
    `Package changed generated bytes: ${path}`,
  );
}

const manifest = JSON.parse(
  readFileSync(join(installed('cli'), 'dist/manifest.json'), 'utf8'),
);
verifyWorker(join(installed('workerd'), 'dist'), manifest);

// A type-only profile must not introduce a dependency in a lazy entry.
const probe = join(cwd, 'lazy.mts');
writeFileSync(
  probe,
  `import type { Globals } from '@hostlib/web/globals/window';
const globals = globalThis as Globals;
export const title = () => globals.Promise.resolve(globals.document.title);
`,
);
execFileSync(
  'tsc',
  [
    '--ignoreConfig',
    '--module',
    'nodenext',
    '--target',
    'es2024',
    '--strict',
    '--verbatimModuleSyntax',
    '--lib',
    'es2024',
    probe,
  ],
  { cwd, stdio: 'inherit' },
);
const emitted = readFileSync(join(cwd, 'lazy.mjs'), 'utf8');
ok(!emitted.includes('import') && !emitted.includes('@hostlib'));
const webExports = JSON.parse(
  readFileSync(join(installed('web'), 'package.json'), 'utf8'),
).exports;
const runtimes = Object.keys(webExports)
  .filter((key) => !key.includes('*') && webExports[key])
  .map((key) => webExports[key].default);
deepStrictEqual(new Set(runtimes).size, runtimes.length);
for (const path of runtimes)
  ok(!readFileSync(join(installed('web'), path), 'utf8').includes('import '));
const coverage = verifyNodePackage(cwd, Object.keys(manifest));
const example = join(cwd, 'lines.mts');
const primary = Number(
  JSON.parse(
    readFileSync(join(installed('node'), 'package.json'), 'utf8'),
  ).version.split('.')[0],
);
const majors = [...lines, primary];
writeFileSync(
  example,
  majors
    .map((major) => {
      const pkg = major === primary ? '@hostlib/node' : `hostlib-node${major}`;
      const path = major === primary ? 'node/fs' : `node/v${major}/fs`;
      const disposable = manifest[path].exports.includes(
        'mkdtempDisposableSync',
      );
      const expected = disposable
        ? ''
        : '// @ts-expect-error unavailable on this release line';
      return `import * as fs${major} from '${pkg}/fs';
import { globals as node${major} } from '${pkg}/globals';
${expected}
fs${major}.mkdtempDisposableSync('cache');
${expected}
node${major}.process.getBuiltinModule('fs').mkdtempDisposableSync('cache');
// @ts-expect-error Private helpers must stay hidden on every line.
await import('${pkg}/_internal/scope');`;
    })
    .join('\n'),
);
const cli = join(cwd, 'node_modules/.bin/hostlib');
execFileSync(cli, ['generate', 'web', '--profile', 'service-worker'], { cwd });
const examples: string[] = [example];
for (const doc of [
  'README.md',
  ...packages.map((name) => join(installed(name), 'README.md')),
]) {
  const markdown = readFileSync(doc, 'utf8');
  for (const [, code] of markdown.matchAll(/```ts\n([\s\S]*?)```/g)) {
    const file = join(cwd, `example-${examples.length}.mts`);
    writeFileSync(file, code!);
    examples.push(file);
  }
}
ok(examples.length > 0, 'Missing README examples');

for (const profile of ['isolated', 'dom']) {
  const file = join(cwd, `${profile}.mts`);
  copyFileSync(`test/${profile}/consumer.ts`, file);
  for (const mode of ['nodenext', 'preserve']) {
    execFileSync(
      'tsc',
      [
        '--ignoreConfig',
        '--strict',
        '--target',
        'es2024',
        '--lib',
        profile === 'dom'
          ? 'es2025,esnext.disposable,dom'
          : 'es2025,esnext.disposable',
        '--module',
        mode,
        '--skipLibCheck',
        'false',
        '--noEmit',
        file,
        coverage,
        ...examples,
      ],
      { cwd, stdio: 'inherit' },
    );
  }
}

match(
  execFileSync(
    join(cwd, 'node_modules/.bin/hostlib'),
    ['explain', 'node/fs/promises', 'readFile'],
    { cwd, encoding: 'utf8' },
  ),
  /node\/buffer#NonSharedBuffer/,
);
execFileSync(
  process.execPath,
  [
    '--input-type=module',
    '-e',
    `
  import { strictEqual } from 'node:assert';
  import { readFile as native } from 'node:fs/promises';
  import { readFile } from '@hostlib/node/fs/promises';
  import { Buffer } from '@hostlib/node/buffer';
  import { globals } from '@hostlib/node/globals';
  import { globals as page } from '@hostlib/web/globals/window';
  import { globals as worker } from '@hostlib/web/globals/worker';
  strictEqual(globals.Buffer, Buffer);
  strictEqual(readFile, native);
  strictEqual(page, globalThis);
  strictEqual(worker, globalThis);
`,
  ],
  { cwd, stdio: 'inherit' },
);

// The CLI's basic commands must run without the optional codegen peers.
const run = (...args: string[]) =>
  execFileSync(cli, args, {
    cwd,
    encoding: 'utf8',
    stdio: 'pipe',
    maxBuffer: 32 * 1024 * 1024,
  });
match(run('--help'), /hostlib generate/);
deepStrictEqual(JSON.parse(run('find', '__missing__', '--json')), []);
ok(
  JSON.parse(run('find', 'FileHandle', '--json')).some(
    (item: { specifier: string }) =>
      item.specifier === '@hostlib/node/fs/promises',
  ),
);
ok(
  JSON.parse(
    run('diff', 'web/globals/window', 'web/globals/worker', '--json'),
  ).removed.includes('document'),
);
// Simulate a newly discovered realm with only the package wildcard.
// Exercise the installed CLI independently of the generator's export resolver.
const webDist = join(installed('web'), 'dist');
for (const ext of ['js', 'd.ts'])
  copyFileSync(
    join(webDist, `window.${ext}`),
    join(webDist, `future2-worker.${ext}`),
  );
for (const op of ['generate', 'check'])
  run(
    op,
    'web',
    '--profile',
    'future2-worker',
    '--snapshot',
    '--out',
    'future',
  );
deepStrictEqual(
  readFileSync(join(cwd, 'future/dist/globals.d.ts')),
  readFileSync(join(webDist, 'window.d.ts')),
);
throws(
  () =>
    run(
      'generate',
      'web',
      '--profile',
      'environment',
      '--snapshot',
      '--out',
      'blocked',
    ),
  /Cannot resolve/,
);
const config = join(cwd, 'hostlib.json');
writeFileSync(config, JSON.stringify({ host: 'node', version: majors[0] }));
run('generate');
run('check');
if (lines.length)
  throws(
    () => run('check', 'node', '--version', String(primary)),
    /Stale output/,
  );
for (const major of majors) {
  run('generate', 'node', '--version', String(major));
  run('check', 'node', '--version', String(major));
}
throws(
  () => run('generate', 'node', '--version', String(primary + 1)),
  /Unsupported Node/,
);
for (const op of ['generate', 'check'])
  run(op, 'web', '--profile', 'service-worker');
const linked = join(cwd, 'linked.mts');
writeFileSync(
  linked,
  `import { globals as node } from './hostlib/node/globals.mjs';
import { globals as worker } from './hostlib/web/globals.mjs';
node.process.version;
worker.clients.claim();
// @ts-expect-error Service workers do not have a document.
worker.document;`,
);
execFileSync(
  'tsc',
  [
    '--ignoreConfig',
    '--strict',
    '--module',
    'nodenext',
    '--target',
    'es2025',
    '--lib',
    'es2025,esnext.disposable',
    '--verbatimModuleSyntax',
    '--outDir',
    'compiled',
    linked,
  ],
  { cwd, stdio: 'inherit' },
);
for (const host of ['node', 'web']) {
  const path = join(cwd, 'compiled', 'hostlib', host, 'globals.mjs');
  ok(!readFileSync(path, 'utf8').includes('import '));
}
for (const op of ['generate', 'check']) {
  run(
    op,
    'node',
    '--version',
    String(primary),
    '--snapshot',
    '--out',
    'snapshots/node',
  );
  run(
    op,
    'web',
    '--profile',
    'service-worker',
    '--snapshot',
    '--out',
    'snapshots/web',
  );
}
for (const host of ['node', 'web'])
  symlinkSync(
    join(cwd, 'snapshots', host),
    join(cwd, 'node_modules', `local-${host}-api`),
    'dir',
  );
for (const [host, files] of [
  ['web', ['dom']],
  ['node', ['node', 'node-docs', 'undici']],
] as const) {
  const base = join(cwd, 'snapshots', host);
  deepStrictEqual(readFileSync(join(base, 'LICENSE')), readFileSync('LICENSE'));
  for (const file of files) {
    const path = `dist/LICENSES/${file}.txt`;
    deepStrictEqual(
      readFileSync(join(base, path)),
      readFileSync(join(installed(host), path)),
    );
  }
}
const snapshotFile = join(cwd, 'snapshot.mts');
writeFileSync(
  snapshotFile,
  `import { globals as worker } from 'local-web-api/globals';
import { globals as node } from 'local-node-api/globals';
import { readFile } from 'local-node-api/fs';
worker.clients.claim();
node.process.getBuiltinModule('fs').readFile satisfies typeof readFile;
// @ts-expect-error A service worker cannot access a page.
worker.document;
// @ts-expect-error The snapshot must leave globals isolated.
process.exit();
`,
);
execFileSync(
  'tsc',
  [
    '--ignoreConfig',
    '--module',
    'nodenext',
    '--target',
    'es2024',
    '--lib',
    'es2025,esnext.disposable',
    '--strict',
    '--skipLibCheck',
    'false',
    '--noEmit',
    snapshotFile,
  ],
  { cwd, stdio: 'inherit' },
);
execFileSync(
  process.execPath,
  [
    '--input-type=module',
    '-e',
    `
import { strictEqual } from 'node:assert';
import { readFile } from 'local-node-api/fs/promises';
import { readFile as native } from 'node:fs/promises';
import { globals } from 'local-web-api/globals';
strictEqual(readFile,native);
strictEqual(globals,globalThis);
`,
  ],
  { cwd, stdio: 'inherit' },
);
const edit = join(cwd, 'hostlib/web/local.txt');
writeFileSync(edit, 'keep');
for (const op of ['generate', 'check'])
  throws(() => run(op, 'web'), /Modified output/);
deepStrictEqual(readFileSync(edit, 'utf8'), 'keep');
throws(() => run('coverage'), /Invalid command/);
throws(
  () => run('generate', 'workerd', '--date', '2025-05-01'),
  /optional profile peers/,
);
for (const peer of ['typescript', 'workerd'])
  symlinkSync(
    resolve('node_modules', peer),
    join(cwd, 'node_modules', peer),
    'dir',
  );
// Both distribution paths must preserve the same declarations and wrappers.
const standard = join(installed('workerd'), 'dist');
const { inputs } = JSON.parse(
  readFileSync(join(standard, 'versions.json'), 'utf8'),
);
run(
  'generate',
  'workerd',
  '--date',
  inputs.compatibilityDate,
  '--out',
  'standard',
);
const modules = (dir: string) =>
  files(dir)
    .filter((file) => file.endsWith('.js') || file.endsWith('.d.ts'))
    .map((file) => file.slice(dir.length + 1));
const generated = join(cwd, 'standard');
deepStrictEqual(modules(generated), modules(standard));
for (const file of modules(standard)) {
  const source = readFileSync(join(standard, file), 'utf8');
  // The profile is itself the package root. Only the notice path moves.
  const notice = 'See dist/LICENSES/workerd.txt in the package.';
  if (file.endsWith('.d.ts') && file !== 'environment.d.ts')
    ok(source.includes(notice), file);
  ok(
    readFileSync(join(generated, file), 'utf8') ===
      source.replace(notice, 'See LICENSES/workerd.txt in the package.'),
    file,
  );
}
for (const [folder, args] of [
  ['dated', ['--date', '2025-05-01', '--flag', 'nodejs_compat']],
  ['experimental', ['--experimental']],
] as const) {
  if (folder === 'dated')
    for (const op of ['generate', 'check'])
      run(op, 'workerd', ...args, '--out', folder);
  else run('generate', 'workerd', ...args, '--out', folder);
  const base = join(cwd, folder);
  deepStrictEqual(
    JSON.parse(readFileSync(join(base, 'package.json'), 'utf8')).license,
    '(MIT AND Apache-2.0)',
  );
  deepStrictEqual(readFileSync(join(base, 'LICENSE')), readFileSync('LICENSE'));
  deepStrictEqual(
    readFileSync(join(base, 'LICENSES/workerd.txt')),
    readFileSync('third_party/workerd/LICENSE'),
  );
  const fixture = join(cwd, `${folder}.mts`);
  writeFileSync(
    fixture,
    `import {globals} from './${folder}/globals.js';
import {connect} from './${folder}/cloudflare/sockets.js';
import {WorkerEntrypoint} from './${folder}/cloudflare/workers.js';
new globals.Response('ok'); void connect; void WorkerEntrypoint;
// @ts-expect-error profile must not leak ambient bindings
fetch('https://example.test');`,
  );
  execFileSync(
    'tsc',
    [
      '--ignoreConfig',
      '--strict',
      '--noEmit',
      '--target',
      'es2024',
      '--module',
      'nodenext',
      '--lib',
      'es2024',
      fixture,
    ],
    { cwd, stdio: 'inherit' },
  );
  ok(
    readFileSync(join(base, 'globals.d.ts'), 'utf8').includes(
      'See LICENSES/workerd.txt in the package.',
    ),
  );
}
if (process.env.HOSTLIB_CANDIDATES) {
  const dest = process.env.HOSTLIB_CANDIDATES;
  mkdirSync(dest, { recursive: true });
  for (const [tarball, alias] of older)
    copyFileSync(
      join(cwd, tarball),
      join(dest, `${alias.replace('hostlib-', '')}.tgz`),
    );
  for (const name of packages) {
    const pkg = JSON.parse(
      readFileSync(join(installed(name), 'package.json'), 'utf8'),
    );
    const archive = `${pkg.name.replace('@', '').replace('/', '-')}-${pkg.version}.tgz`;
    ok(archives.includes(join(cwd, archive)));
    copyFileSync(join(cwd, archive), join(dest, `${name}.tgz`));
  }
}
