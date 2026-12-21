# hostlib

Use Window, Worker and Node APIs in one TypeScript program. Each host has
its own module scope. Importing a profile adds no ambient host declarations.

```ts
import { globals as page } from '@hostlib/web/window';
import type { Globals as WorkerGlobals } from '@hostlib/web/worker';

export const connect = (port: Pick<WorkerGlobals, 'postMessage'>) => {
  page.document.querySelector('button')?.addEventListener('click', () => {
    port.postMessage(page.location.href);
  });
};
```

Each `globals` value is the **current realm's globalThis**. A profile describes
a host. It cannot create that host, polyfill missing functionality or enforce
a sandbox. Use type-only imports when describing a different realm.

## Packages

| Package | Entry points | Scope |
| --- | --- | --- |
| [@hostlib/web](packages/web) | `/window`, `/worker` | Generated from TypeScript 7.1.2 |
| [@hostlib/node](packages/node) | `/globals`, `/buffer`, `/fs/promises` | Handwritten subset |
| [@hostlib/cli](packages/cli) | `hostlib` | Offline index of the profiles in this build |

Each package ships independently with zero runtime dependencies. The
workspace root and [generator](tools/generator) are private. This prototype
has not been published.

```ts
import { Buffer } from '@hostlib/node/buffer';
import { globals as node } from '@hostlib/node/globals';
import { readFile } from '@hostlib/node/fs/promises';

const bytes: Buffer = await readFile('package.json');
node.Buffer === Buffer; // true in an unmodified Node realm
bytes.toString('utf8');
```

For an [ES-only consumer](test/isolated/consumer.ts), set `lib` to
`["ES2024"]`, `types` to `[]` and `skipLibCheck` to `false`. Existing
[DOM projects](test/dom/consumer.ts) can keep their global types.
Other dependencies can still introduce ambient declarations.

## Reproduce the comparison

Use Node 24.19.0 and pnpm 12.30.1 from the workspace root.

```sh
pnpm install --frozen-lockfile
pnpm test
pnpm hostlib list
pnpm hostlib find Buffer
pnpm hostlib diff web/window web/worker
```

The two Web inputs share 270 top-level value names. Another 670 occur only
in Window and 25 only in Worker. The comparison excludes the synthetic
globalThis link. Matching names alone cannot establish signature compatibility,
permissions or actual runtime support.

The generator reads the compiler's bundled libraries with `typescript/sync`.
It preserves merged declarations and overloads in a private module scope.
A local globalThis binding keeps recursive references in self and defaultView
inside the profile. Instance members supply setters and event overloads.
Remaining bindings are read-only views.

The Worker input mixes worker kinds and uses DedicatedWorkerGlobalScope for
its top-level events. It cannot establish exact exposure in each worker kind.
The Node package covers selected Buffer operations, process members and
readFile overloads. The CLI derives its Node index from those declarations.

## Development

`pnpm test` regenerates the profiles, checks both consumers with full
declaration checking, runs Biome and runs Vitest. Negative type fixtures
fail if a forbidden access starts compiling. Runtime tests run on Node.

To inspect a package, run `pnpm --filter @hostlib/web pack` from the root.
The packing hook removes scripts and development dependencies. The Web
tarball retains TypeScript's license and notices.
