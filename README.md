# hostlib

**Import browser, worker, and Node.js APIs in TypeScript without adding globals to every file.**

## Why hostlib?

You move a search indexer off the main thread and into a Web Worker. It still
writes progress to `document.title`. If the page and worker share a TypeScript
project with the DOM library enabled, that line can pass type checking and
then crash the worker.

TypeScript gives the files in a project a shared set of global declarations.
Your page and worker run in different environments. **hostlib lets each module
import the environment it uses**, so the editor can tell you which APIs belong
there.

In `indexer.ts`, the worker sends progress to the page.

```ts
import { globals as worker } from '@hostlib/web/dedicated-worker';

export const reportProgress = (percent: number) => {
  worker.postMessage(percent);
  // worker.document.title = 'Indexing';  // Property 'document' does not exist.
};
```

In `page.ts`, the page owns the document.

```ts
import { globals as page, type Worker } from '@hostlib/web/window';

export const showProgress = (indexer: Worker) => {
  indexer.onmessage = (event) => {
    page.document.title = `Indexing ${event.data}%`;
  };
};
```

Both files can use **one `tsconfig.json`**. With the [setup below](#getting-started),
a bare `document` also fails to type-check in shared code. A reviewer can see
when a change introduces a browser dependency by looking at the imports.

## When to use it

- **An app targets several runtimes.** Keep page, worker, and server entry
  points in one project while giving each its own API completions.
- **A library has a portable core.** Keep platform access in adapters and
  make the inputs to shared functions explicit.
- **Two platforms use the same name.** Import both versions of a type such
  as `Request` under distinct names without merging their declarations.

If your application runs in one environment, its standard global types may
already be enough. If you need to prohibit a worker from importing page code,
use project boundaries or import rules. TypeScript checks the environment you
choose. It cannot infer where you will deploy a file.

## Getting started

Install only the packages you need. The page and worker example above
uses `@hostlib/web` alone.

| Package | Use it to | Install |
| --- | --- | --- |
| [@hostlib/web](packages/web/README.md) | Type browser pages, workers, and audio worklets | `npm install @hostlib/web` |
| [@hostlib/node](packages/node/README.md) | Use Node.js built-ins and globals in server modules | `npm install @hostlib/node` |
| [@hostlib/workerd](packages/workerd/README.md) | Write Cloudflare Workers with typed bindings | `npm install @hostlib/workerd` |
| [@hostlib/cli](packages/cli/README.md) | Find APIs and compare environments from the terminal | `npm install -D @hostlib/cli` |

The libraries ship as ESM with TypeScript declarations. The CLI is optional.

### Configure TypeScript

For an ESM project, start with ECMAScript globals only. Keep your existing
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

## Choose an import

| Where the code runs | Import from |
| --- | --- |
| Browser page | `@hostlib/web/window` |
| Dedicated worker | `@hostlib/web/dedicated-worker` |
| Shared worker | `@hostlib/web/shared-worker` |
| Service worker | `@hostlib/web/service-worker` |
| Audio worklet | `@hostlib/web/audio-worklet` |
| Node.js globals | `@hostlib/node/globals` |
| Node.js built-ins | Replace `node:` with `@hostlib/node/` |
| Cloudflare Workers | `@hostlib/workerd/globals`, `@hostlib/workerd/cloudflare/workers` |

At runtime, `globals` is the current environment's `globalThis`. The import
selects its TypeScript type. It creates no new environment and adds no
polyfills. Native module imports preserve the original functions and classes.

### Compare two platforms without loading either

```ts
import type { Request as BrowserRequest } from '@hostlib/web/window';
import type { Request as WorkerRequest } from '@hostlib/workerd/globals';

export type WorkerOnlyKeys = Exclude<keyof WorkerRequest, keyof BrowserRequest>;
```

Type-only imports disappear from the emitted JavaScript. This comparison
finds differences in property names. Shared names can have different types.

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
[Cloudflare Workers](packages/workerd/README.md) for class-based handlers,
[web profiles](packages/web/README.md) for worker selection, and the
[CLI](packages/cli/README.md) to find which environments declare an API.

## License

[MIT](LICENSE)
