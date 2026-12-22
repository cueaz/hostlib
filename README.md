# hostlib

Import the platform APIs your TypeScript file uses. A browser page, a worker,
and a Node.js script can share one TypeScript project without making
`document`, `process`, or `Buffer` available in every file.

```ts
import { globals as page } from '@hostlib/web/window';

export const showStatus = (message: string) => {
  const status = page.document.querySelector('[role="status"]');
  if (status) status.textContent = message;
};
```

## Choose a package

| Where the file runs | Import from |
| --- | --- |
| Browser page | `@hostlib/web/window` |
| Dedicated worker | `@hostlib/web/dedicated-worker` |
| Shared worker | `@hostlib/web/shared-worker` |
| Service worker | `@hostlib/web/service-worker` |
| Audio worklet | `@hostlib/web/audio-worklet` |
| Node.js | `@hostlib/node/<builtin>` or `@hostlib/node/globals` |
| Cloudflare Workers | `@hostlib/workerd/globals`, `@hostlib/workerd/cloudflare/workers` |

Each package ships separately as ESM with its own declarations. To use the
unpublished packages from this checkout, run the following in the repository
with Node.js 24.19 and pnpm 12.30.1. Replace `web` with the package you need.

```sh
pnpm install --frozen-lockfile --ignore-scripts
pnpm --filter @hostlib/web pack --pack-destination /tmp
```

In your application, run `npm install /tmp/hostlib-web-0.0.0.tgz`.

## Keep host APIs explicit

For a project that should see only ECMAScript by default, use these compiler
options. Existing projects can keep their DOM or Node types during migration.
Any ambient types you keep will still be visible across the project.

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

Use a type-only import to describe an object without loading a runtime module.
For example, this function can render into a page supplied by its caller.

```ts
import type { Document } from '@hostlib/web/window';

export const setTitle = (page: Document, title: string) => {
  page.title = title;
};
```

At runtime, `globals` is the current realm's `globalThis`. Importing the window
profile inside a worker cannot create a document. Choose the profile that
matches where the code will run and check optional APIs before using them.

## Read a file in Node.js

```ts
import { readFile } from '@hostlib/node/fs/promises';

export const readText = (path: string) => readFile(path, 'utf8');
export const readBytes = (path: string) => readFile(path);
```

The encoding selects a string or a Buffer. Replace the `node:` prefix of a
built-in with `@hostlib/node/`, including nested paths such as
`@hostlib/node/stream/promises`. See the [Node package](packages/node/README.md)
for file handles, cancellation, and runtime compatibility.

## Serve a Cloudflare Worker

```ts
import { globals, type ExportedHandler } from '@hostlib/workerd/globals';

export default {
  async fetch(_request, env) {
    return new globals.Response(env.GREETING);
  },
} satisfies ExportedHandler<{ GREETING: string }>;
```

Configure the `GREETING` binding in your Worker deployment. See the
[Workers package](packages/workerd/README.md) for class-based handlers,
[web profiles](packages/web/README.md) for worker selection, and the
[CLI](packages/cli/README.md) to find which profiles expose an API.
