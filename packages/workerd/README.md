# @hostlib/workerd

**Write Cloudflare Workers with explicit imports for Worker globals, handler types, and native classes.**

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

## Runtime support

- `@hostlib/workerd/globals` exposes the current global object and types
  such as `ExportedHandler`, `Request`, and `ExecutionContext`.
- `@hostlib/workerd/cloudflare/workers` re-exports supported values from
  `cloudflare:workers`. It requires a runtime that provides that module.

Other Cloudflare modules, including `cloudflare:sockets`, have no package
subpath in this release. The declarations target one compatibility date
with no extra flags. Check your deployment's date and flags, and supply
your own binding types. Use `import type` when only a type is needed.
