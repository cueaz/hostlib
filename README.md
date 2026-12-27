# hostlib

Import browser, worker, and Node.js APIs per file in TypeScript without
adding `DOM` to `lib` or `node` to `types` in your `tsconfig.json`.

A browser page has a `document`. A web worker doesn't. If they share a
`tsconfig.json` with `DOM` enabled, TypeScript accepts `document.title` in
both files.

With hostlib, you can keep one TypeScript project and get different
completions in each file. TypeScript accepts `page.document` and reports
an error on `worker.document`, even with `DOM` enabled.

```sh
npm install @hostlib/web
```

Here a worker counts the words in a draft. The page displays the count
in the browser tab.

```ts
// worker.ts
import { globals as worker } from '@hostlib/web/globals/dedicated-worker';

worker.onmessage = ({ data }) => {
  if (typeof data === 'string') {
    worker.postMessage(data.match(/\S+/g)?.length ?? 0);
  }
};
```

```ts
// page.ts
import { globals as page } from '@hostlib/web/globals/window';

const counter = new page.Worker('./worker.js', { type: 'module' });

counter.onmessage = ({ data }) => {
  page.document.title = `${data} words`;
};

counter.postMessage('A work in progress');
```

Bundle both files as ES modules and serve `page.js` and `worker.js` next
to the HTML page. Load `page.js` with `<script type="module" src="./page.js"></script>`.
The tab title changes to `4 words`.

## Packages

Install only the packages your project uses. The CLI is optional.

| Package | Provides | Install |
| --- | --- | --- |
| [@hostlib/web](packages/web/README.md) | Browser pages, workers, and audio worklets | `npm install @hostlib/web` |
| [@hostlib/node](packages/node/README.md) | Node.js globals and built-in modules | `npm install @hostlib/node@24` |
| [@hostlib/workerd](packages/workerd/README.md) | Cloudflare Workers APIs | `npm install @hostlib/workerd` |
| [hostlib](apps/cli/README.md) | API search and code generation | `npm install -D hostlib` |

## When to use hostlib

Use hostlib when several runtimes share a TypeScript project, when a
[portable library](#nodejs) needs a small platform-specific adapter, or
when you need [two versions of the same type](#sharing-types-across-runtimes)
in one file. If every file runs in the same environment, the standard
global types may already cover your needs.

At runtime, `globals` is the current `globalThis`. The import path tells
TypeScript which APIs to expect. It doesn't change where the code runs.

## Configure TypeScript

You can adopt hostlib one file at a time. Existing globals stay in scope.
For example, with `DOM` enabled, a worker can still refer to `document`
directly. To catch that mistake too, start with only ECMAScript globals.

For an ESM project with `"type": "module"` in `package.json`, the page and
worker above can share this `tsconfig.json`.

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

The `lib` setting selects the built-in declarations. `"types": []` disables
automatic inclusion of installed `@types` packages. If you use a bundler,
keep your existing module settings.

## Examples

### Node.js

A Markdown parser can run in the browser and on the server. Only the server
needs to know how to read a file.

```ts
import { readFile } from '@hostlib/node/fs/promises';

export const loadMarkdown = (path: string) => readFile(path, 'utf8');
```

Pass the resulting string to the parser. You get the native
`node:fs/promises` function without adding `node` to `types` or introducing
`process` and `Buffer` as globals in the parser.

Match the package major to your Node.js version. The install command above
targets Node.js 24. For Node.js declarations, use
`"lib": ["ES2025", "ESNext.Disposable"]`. You can keep your existing `target`.

### Cloudflare Workers

```ts
import { globals, type ExportedHandler } from '@hostlib/workerd/globals';

export default {
  async fetch(_request, env) {
    return new globals.Response(env.GREETING);
  },
} satisfies ExportedHandler<{ GREETING: string }>;
```

Set the `GREETING` binding in your Worker configuration.

### Sharing types across runtimes

The browser and Cloudflare both have a `Request`. Cloudflare's version
also carries request metadata in `cf`. You can use both declarations in
the same file.

```ts
import type { Request as BrowserRequest } from '@hostlib/web/globals/window';
import type { Request as CloudflareRequest } from '@hostlib/workerd/globals';

export const requestUrl = (request: BrowserRequest | CloudflareRequest) =>
  request.url;

export const metadata = (request: CloudflareRequest) => request.cf;
```

Neither import adds JavaScript to your bundle.

## Import paths

| Environment | Import from |
| --- | --- |
| Browser page | `@hostlib/web/globals/window` |
| Dedicated worker | `@hostlib/web/globals/dedicated-worker` |
| Shared worker | `@hostlib/web/globals/shared-worker` |
| Service worker | `@hostlib/web/globals/service-worker` |
| Audio worklet | `@hostlib/web/globals/audio-worklet` |
| Combined worker APIs | `@hostlib/web/globals/worker` |
| Node.js globals | `@hostlib/node/globals` |
| Node.js built-ins | Replace `node:` with `@hostlib/node/` |
| Cloudflare Workers | `@hostlib/workerd/globals`, `@hostlib/workerd/cloudflare/workers` |

Choose the specific worker type when you know it. The combined declarations
include APIs that some workers lack. Importing a profile doesn't polyfill
missing APIs. If worker code must never import the window profile, enforce
that boundary with a lint rule.

## CLI

Use the [CLI](apps/cli/README.md) to find an import or compare
two environments.

```sh
npx hostlib find FileHandle
npx hostlib diff web/globals/window web/globals/service-worker
```

## License

The generator and runtime modules use [MIT](LICENSE). Node.js declarations
retain MIT. Web and workerd declarations retain Apache-2.0. Each package
includes the license texts for the files it distributes.
