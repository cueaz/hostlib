# hostlib

Import browser, worker, and Node.js APIs per file without adding `DOM` to
`lib` or `node` to `types` in your `tsconfig.json`.

A page and a worker can share one TypeScript project. Only the page has a
`document`. If you enable DOM types for the whole project, TypeScript can
accept `document.title` in the worker too.

With hostlib, the import tells your editor which APIs to offer. The worker
can report progress, and the page can display it.

**`indexer.ts` · Dedicated worker**

```ts
import { globals as worker } from '@hostlib/web/globals/dedicated-worker';

export const reportProgress = (percent: number) => {
  worker.postMessage(percent);
  // worker.document.title = 'Indexing'; // Type error: no document here.
};
```

**`page.ts` · Browser page**

```ts
import { globals as page, type Worker } from '@hostlib/web/globals/window';

export const showProgress = (indexer: Worker) => {
  indexer.onmessage = ({ data }) => {
    if (typeof data === 'number') page.document.title = `Indexing ${data}%`;
  };
};
```

The worker profile rejects `worker.document` even if DOM types are enabled.
To catch **bare** `document` references too, [start with ECMAScript globals
only](#configure-typescript).

## When to use hostlib

- **Several runtimes share a project.** Give each entry point the completions
  for its runtime without maintaining a separate tsconfig for each one.
- **A library has a portable core.** Let a [Node.js adapter](#read-a-file-in-nodejs)
  read a file and pass a string to a parser that also runs in the browser.
- **Two hosts define the same type name.** Refer to the [browser and Cloudflare
  versions of `Request`](#compare-two-request-types) in the same file without
  merging their declarations.

If every file runs in the same environment, its standard global types may
already cover your needs.

**You choose the profile.** At runtime, `globals` is the current `globalThis`.
Importing the window profile in a worker can make `page.document` type-check,
but it cannot create a document. To forbid that import, use a lint rule or
enforce a boundary between entry points in your build.

## Getting started

Install only the packages you need. The page and worker example above
uses `@hostlib/web` alone.

| Package | Use it to | Install |
| --- | --- | --- |
| [@hostlib/web](packages/web/README.md) | Type browser pages, workers, and audio worklets | `npm install @hostlib/web` |
| [@hostlib/node](packages/node/README.md) | Use Node.js built-ins and globals in server modules | `npm install @hostlib/node@24` |
| [@hostlib/workerd](packages/workerd/README.md) | Write Cloudflare Workers with typed bindings | `npm install @hostlib/workerd` |
| [hostlib](apps/cli/README.md) | Find APIs and generate project-specific entry points | `npm install -D hostlib` |

The libraries ship as ESM with TypeScript declarations.
For Node.js, match the package major to your runtime. The example installs
the Node.js 24 declarations. Imports such as `@hostlib/node/fs` stay the
same across supported majors.

### Configure TypeScript

For the page and worker example, use these settings in an ESM project
(`"type": "module"` in `package.json` or `.mts` files). Keep your existing
module settings if your bundler already resolves package exports.

```json
{
  "compilerOptions": {
    "target": "ES2024",
    "module": "NodeNext",
    "strict": true,
    "lib": ["ES2024"],
    "types": []
  }
}
```

`lib` selects the built-in declarations. `types` controls automatic inclusion
of installed type packages. You can migrate one file at a time while keeping
your current settings. Any ambient declarations still loaded by the project
remain visible to every file.

For projects importing `@hostlib/node`, set `"lib": ["ES2025", "ESNext.Disposable"]`
to include Float16 arrays and disposal protocols. You can keep your existing
emit target. No hostlib import adds standard libraries to your project.

## Choose an import

Use `@hostlib/<host>/globals` for the global object. Web has multiple realms,
so add a profile after `globals/`. Native modules keep their own paths.

| Where the code runs | Import from |
| --- | --- |
| Browser page | `@hostlib/web/globals/window` |
| Combined worker APIs | `@hostlib/web/globals/worker` |
| Dedicated worker | `@hostlib/web/globals/dedicated-worker` |
| Shared worker | `@hostlib/web/globals/shared-worker` |
| Service worker | `@hostlib/web/globals/service-worker` |
| Audio worklet | `@hostlib/web/globals/audio-worklet` |
| Node.js globals | `@hostlib/node/globals` |
| Node.js built-ins | Replace `node:` with `@hostlib/node/` |
| Cloudflare Workers | `@hostlib/workerd/globals`, `@hostlib/workerd/cloudflare/workers` |

Prefer the specific worker profile when you know the worker kind. The
combined profile includes APIs that some workers lack. hostlib supplies no
polyfills. Native module imports preserve the original functions and classes.

### Compare two Request types

Cloudflare exposes an optional `cf` property on its request type. The
browser declaration has no such property. You can check the difference
without importing either runtime.

```ts
import type { Request as BrowserRequest } from '@hostlib/web/globals/window';
import type { Request as WorkerRequest } from '@hostlib/workerd/globals';

type WorkerOnlyKeys = Exclude<keyof WorkerRequest, keyof BrowserRequest>;
export const cloudflareKey: WorkerOnlyKeys = 'cf';
```

Both imports disappear from the emitted JavaScript. Aliases keep the names
distinct in this file. TypeScript still checks assignments by structure, so
different names alone do not make two types incompatible.

### Read a file in Node.js

```ts
import { readFile } from '@hostlib/node/fs/promises';

export const readText = (path: string) => readFile(path, 'utf8');
export const readBytes = (path: string) => readFile(path);
```

The first function returns a promise for a string. The second returns a
promise for a Buffer. See [Node.js](packages/node/README.md) for file handles,
cancellation, and runtime compatibility.

### Serve a Cloudflare Worker

```ts
import { globals, type ExportedHandler } from '@hostlib/workerd/globals';

export default {
  async fetch(_request, env) {
    return new globals.Response(env.GREETING);
  },
} satisfies ExportedHandler<{ GREETING: string }>;
```

Configure the `GREETING` binding in your deployment. See
[Cloudflare Workers](packages/workerd/README.md) for class-based handlers.

## Find an API

```sh
npx hostlib find FileHandle
npx hostlib diff web/globals/window web/globals/service-worker
```

The [CLI](apps/cli/README.md) can also generate a typed entry point for
each environment and check it in CI. Direct imports work without the CLI.

## License

The generator and runtime modules use [MIT](LICENSE). Node.js declarations
retain MIT. Web and workerd declarations retain Apache-2.0. Each package
includes the license texts for the files it distributes.
