# @hostlib/node

Import Node.js built-ins by replacing `node:` with `@hostlib/node/`.
Use `@hostlib/node/globals` for the Node global object and global types.

```ts
import { open, readFile } from '@hostlib/node/fs/promises';
import { globals, type AbortSignal } from '@hostlib/node/globals';

export const readText = async (path: string, signal?: AbortSignal) => {
  const handle = await open(path, 'r');
  try {
    return await readFile(handle, { encoding: 'utf8', signal });
  } finally {
    await handle.close();
  }
};

const controller = new globals.AbortController();
const text = await readText('package.json', controller.signal);
```

## Using built-ins

The same rule works for nested entry points, default exports and types.

```ts
import assert from '@hostlib/node/assert/strict';
import { Buffer } from '@hostlib/node/buffer';
import { globals, type NodeJS } from '@hostlib/node/globals';
import { basename } from '@hostlib/node/path';

const env: NodeJS.ProcessEnv = globals.process.env;
assert.equal(Buffer, globals.Buffer);
export const directory = basename(env.HOME ?? globals.process.cwd());
```

The package covers the `node:` modules declared by its pinned
`@types/node` release. Each JavaScript entry re-exports the native module.
Availability depends on your Node version, build, platform and flags.
Importing an unavailable built-in raises the native error.

## TypeScript

Use NodeNext or a bundler that understands package exports. Set
`"types": []` to opt out of automatic ambient type packages.
Use `"lib": ["ES2024"]` if your project also needs to exclude browser globals.

Import related types and values from the same package. A native stream or
file handle typed by a separate copy of `@types/node` can carry a different
unique symbol even when the JavaScript objects are identical.

`globals` refers to the current realm. CommonJS wrapper parameters such as
`require` and `__dirname` are available as the `CommonJS` type for injected
bindings. They are absent from the ESM global object.
