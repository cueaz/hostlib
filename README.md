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
| [@hostlib/node](packages/node) | `/globals`, `/buffer`, `/fs/promises` | Generated from curated declarations |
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
pnpm hostlib explain node/fs/promises readFile
pnpm hostlib explain web/window fetch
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

## Trace a declaration

`hostlib explain node/fs/promises readFile` reports both overloads and
the symbol they reference.

```text
node/fs/promises#readFile
contracts/node/fs/promises.d.ts (lines 8, 9)
Direct dependencies (1)
  node/buffer#Buffer
Reachable declarations excluding root (1)
```

Node source paths are relative to [tools](tools). Web locations refer to
the named compiler library. A declaration ID combines an entry point and a
local name. Both `node/globals Buffer` and `node/buffer Buffer` resolve to
`node/buffer#Buffer`. The two Web profiles have distinct Request symbols.

The [graph](tools/generator/graph.ts) records references between indexed host
declarations. Type and value declarations of a merged symbol share a node.
Overloads contribute all their source lines and the union of their edges.
Recursive references can include the declaration itself. The reachable count
visits each symbol once and excludes the starting symbol. ECMAScript types,
local type parameters and generated helper declarations are outside this graph.
An edge describes a source reference. It cannot establish runtime reachability
or prove that the referenced host feature is supported.

## Compiler checks

1. Bind each ambient Web input in a separate program. Bind the curated Node
   modules together so imports and re-exports resolve to the original symbols.
2. Generate declarations and JavaScript in a staging directory. Validate
   every runtime export against the native binding or current realm.
3. Compile a fresh ES-only consumer of the staged modules. Check exact global
   keys, value exports and public names. Reject unexpected declaration files.
4. [Rebuild the graph](tools/generator/verify.ts) in the combined program
   and compare declaration identities, source lines, aliases and edges against
   the inputs. This detects changed bindings, including changes that still
   type-check. Check the preserved source text separately so changes to
   primitive types and literal unions also fail.
5. Within the combined program, check the type and writability of each Web
   global against its scope member or original binding. Reject ambient
   augmentations in generated code. The [Node fixture](test/native.ts)
   checks that installed Node declarations satisfy the published subset.
   These checks cannot prove runtime availability or behavioral equivalence.
6. Replace the requested output directories only after validation. If a later
   rename fails, restore previously replaced directories.

## Development

`pnpm test` regenerates the profiles, checks both consumers with full
declaration checking, runs Biome and runs Vitest. Negative type fixtures
fail if a forbidden access starts compiling. Runtime tests run on Node.

`pnpm test:pack` compares consecutive builds byte for byte, packs each
workspace independently, and installs the tarballs offline in a temporary
consumer using npm. It checks package contents, CLI lookup, runtime identity
and both fixtures with NodeNext and bundler resolution.

To inspect a package, run `pnpm --filter @hostlib/web pack` from the root.
The packing hook removes scripts and development dependencies. The Web
tarball retains TypeScript's license and notices.
