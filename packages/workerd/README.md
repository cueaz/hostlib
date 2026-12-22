# @hostlib/workerd

Write Cloudflare Workers with explicit imports for Worker globals, handler types, and native classes.

## Why use it?

A browser and a Cloudflare Worker both expose `Request` and `Response`.
A Worker handler also receives deployment bindings and an execution context.
When you share code between the two, importing Worker types keeps that
contract local to the handler. Your browser files can keep their own DOM types.

## Install

```sh
npm install @hostlib/workerd
```

Use an ESM Worker and a TypeScript resolver that supports package exports.
Use `"lib": ["ES2024"]` and `"types": []` to start with ECMAScript globals only.
The examples assume a text binding named `GREETING`. Configure it in your
Worker deployment. Declaring the TypeScript type alone does not provision it.

## Usage

### Type a fetch handler and its bindings

```ts
import { globals as worker, type ExportedHandler } from '@hostlib/workerd/globals';

type Env = { GREETING: string };

export default {
  async fetch(request, env) {
    const url = new worker.URL(request.url);
    const name = url.searchParams.get('name') ?? 'world';
    return new worker.Response(`${env.GREETING}, ${name}!`);
  },
} satisfies ExportedHandler<Env>;
```

With `GREETING` set to `Hello`, a request to `/?name=Ada` returns
`Hello, Ada!`. The handler receives `env` from the runtime.

### Use a class entry point

For a class-based Worker, import the native base class and access bindings
through `this.env`.

```ts
import { WorkerEntrypoint } from '@hostlib/workerd/cloudflare/workers';
import { globals as worker } from '@hostlib/workerd/globals';

export default class Greeting extends WorkerEntrypoint<{ GREETING: string }> {
  override async fetch() {
    return new worker.Response(this.env.GREETING);
  }
}
```

### Connect to a TCP service

Replace the native `cloudflare:` prefix with `@hostlib/workerd/cloudflare/`.

```ts
import { connect } from '@hostlib/workerd/cloudflare/sockets';

export const openSocket = (hostname: string, port: number) =>
  connect({ hostname, port });
```

## Runtime support

The standard profile targets compatibility date `2026-12-17` with no extra
flags. Check your deployment's date, flags and bindings before relying on an
API. The native module paths cover `workers`, `durable-objects`, `email`,
`node`, `pipelines`, `sockets` and `workflows`. Value imports require the
corresponding runtime module. For example, local workerd can fail to load
`cloudflare:email`. Use `import type` when you only need the declaration.

For Pages assets, import the `AssetModule` type from `@hostlib/workerd/assets`
to describe a module supplied by your bundler. Your project controls asset
resolution. This package does not register a global `assets:*` wildcard.

## Target a different compatibility date

Install the optional CLI and its code generation peers to produce a local
profile for your deployment.

```sh
npm view hostlib peerDependencies
npm install -D hostlib typescript workerd
npx hostlib workerd --date 2025-05-01 --flag nodejs_compat --out ./worker-api
```

Import `globals` and `ExportedHandler` from `./worker-api/globals.js` in a
module next to that directory. You can compare the profile's `coverage.json`
with another profile using `npx hostlib compare old.json new.json`.
Deployment bindings remain specific to your application.

## Versions

The package uses semantic versions. Its default date and flags are pinned
within a major. An update to the runtime alone cannot advance your profile.
Pin the CLI and its peers in the project lockfile for reproducible profiles. See `dist/versions.json` in the
installed package for the exact inputs used to generate its declarations.

## License

The JavaScript runtime uses MIT. The TypeScript declarations are adapted
from workerd under Apache-2.0. See `LICENSE` and `dist/LICENSES/workerd.txt`
in the package.
