# hostlib

Use Window, Worker and Node types in one TypeScript program without adding
their names to the global scope.

```ts
import { globals as page } from 'hostlib/web/window';
import type { Globals as WorkerGlobals } from 'hostlib/web/worker';

export function connect(worker: Pick<WorkerGlobals, 'postMessage'>) {
  page.document.querySelector('button')?.addEventListener('click', () => {
    worker.postMessage(page.location.href);
  });
}
```

Each `globals` export is the **current realm's globalThis**. Importing a
profile selects a static contract. It cannot start a worker, detect a browser,
provide missing APIs, or sandbox code. Use type-only imports for contracts
outside the current realm.

## Try the prototype

Use Node 24.19.0 and pnpm 12.30.1. The package is private and runs from this
checkout. No runtime dependencies are required.

```sh
pnpm install --frozen-lockfile
pnpm test
pnpm hostlib list
pnpm hostlib find Buffer
pnpm hostlib diff web/window web/worker
```

The CLI reads the generated manifest without importing any host module.
`find` distinguishes access paths even when they share a declaration.

```text
hostlib/node/buffer  export Buffer, type Buffer
hostlib/node/globals  globals.Buffer, type Buffer
```

```ts
import { Buffer } from 'hostlib/node/buffer';
import { globals as node } from 'hostlib/node/globals';
import { readFile } from 'hostlib/node/fs/promises';

const bytes: Buffer = await readFile('package.json');
node.Buffer === Buffer; // true in an unmodified Node realm
bytes.toString('utf8');
```

For a consumer with no implicit host types, use `"lib": ["ES2024"]`,
`"types": []` and `"skipLibCheck": false`. Existing DOM projects can keep
their ambient declarations. Other dependencies can still introduce globals.
See [isolated usage](test/isolated.ts) and [DOM coexistence](test/dom/consumer.ts).

## What the prototype measures

Can a single program retain the distinctions between host APIs when the
original declarations expect separate global scopes?

| Profile | Source | Declared global names |
| --- | --- | ---: |
| web/window | TypeScript 6.0.3 lib.dom.d.ts | 925 |
| web/worker | TypeScript 6.0.3 lib.webworker.d.ts | 285 |
| node/globals | Handwritten Node 24 subset | 2 |

The two Web inputs share 260 global names. The remaining 665 Window names
and 25 Worker names are specific to one input. Reproduce this comparison
with `diff`. It counts distinct top-level value bindings, excluding the
synthetic `globalThis` link. A common spelling says nothing about compatible
signatures, permissions, implementation quality or runtime availability.

The [Web adapter](src/surface.ts) keeps original declarations together in
a private module scope. It indexes type and value names independently,
preserves overloads and declaration merging, and shadows `globalThis` locally
so recursive references stay in the profile. Instance members take precedence
for property setters and event inference. Other bindings are read-only views.
Only `globals` is emitted as a JavaScript value per Web module.

The Worker input mixes several worker kinds. Its top-level event signatures
use DedicatedWorkerGlobalScope, which hostlib also uses for instance members.
It is **not** a precise exposure list for any individual worker kind.
The Node subset includes selected Buffer operations, process members and
readFile overloads. No workerd profile, polyfills or runtime guards are included.

## Verification

`pnpm test` regenerates all profiles, checks both consumer programs with
strict declaration checking, runs Biome and tests the generated modules
on Node. Negative fixtures fail the build if an expected error disappears.
The DOM fixture augments the consumer's Window and global scope and checks
that neither field leaks through self or defaultView. Node tests check
identity, native errors, exported values and CLI results. Browser execution
and full behavioral equivalence remain untested.

Generated Web declarations retain Microsoft's notices. The build includes
the TypeScript license and third-party notices under dist. Hostlib's own
sources are MIT licensed.
