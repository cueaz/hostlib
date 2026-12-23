# @hostlib/node

Import Node.js built-ins and global types without introducing Node globals into every TypeScript file.

## Why use it?

A server adapter needs `readFile`. A parser shared with the browser only
needs the file contents. Loading ambient Node types for the adapter can also
make `process` and `Buffer` available to the parser at compile time.
With `@hostlib/node`, the adapter can import everything it needs while
the parser keeps a plain `string` or `Uint8Array` interface.

## Install

```sh
npm install @hostlib/node@24
```

Use ESM with NodeNext or a bundler that understands package exports. The
package includes its declarations. Set `"types": []` in your TypeScript
compiler options to opt out of automatically loading ambient type packages.
Existing references to ambient Node types still apply.

Include the ECMAScript types used by Node's declarations explicitly.
For example, with TypeScript 7.1, use these compiler options.

```json
{
  "compilerOptions": {
    "module": "NodeNext",
    "lib": ["ES2025", "ESNext.Disposable"],
    "types": [],
    "strict": true
  }
}
```

This covers `Float16Array` and the disposal protocols used by file handles.
The package leaves your choice of standard libraries intact.

## Usage

### Import a built-in

Replace the `node:` prefix with `@hostlib/node/`. Nested paths follow the
same rule. Passing an encoding to `readFile` gives you text. Omit it to
receive a Buffer.

```ts
import { readFile } from '@hostlib/node/fs/promises';
import { join } from '@hostlib/node/path';

export const readConfig = (directory: string) =>
  readFile(join(directory, 'config.json'), 'utf8');
```

### Access globals and their types

```ts
import { Buffer } from '@hostlib/node/buffer';
import { globals as node, type NodeJS } from '@hostlib/node/globals';

const env: NodeJS.ProcessEnv = node.process.env;
export const region = env.REGION ?? 'local';
export const bytes = Buffer.from(region);
```

`node` is the current `globalThis`. The imported `Buffer` is the same
constructor as `node.Buffer`. CommonJS wrapper parameters such as `require`
and `__dirname` are described by the `CommonJS` type for callers that inject
them. They are absent from the ESM global object.

### Cancel a read on an open file

```ts
import { open, readFile } from '@hostlib/node/fs/promises';
import { globals as node, type AbortSignal } from '@hostlib/node/globals';

export const readText = async (path: string, signal: AbortSignal) => {
  const handle = await open(path, 'r');
  try {
    return await readFile(handle, { encoding: 'utf8', signal });
  } finally {
    await handle.close();
  }
};

const text = await readText('package.json', node.AbortSignal.timeout(5000));
```

## Compatibility

Install the major matching your deployment. Node 22, 24 and 26 have
separate releases of the same package. For example, use
`npm install @hostlib/node@24` and keep the same imports when upgrading.

```ts
import { globals as node } from '@hostlib/node/globals';
import { readFile } from '@hostlib/node/fs/promises';

const config = await readFile('config.json', {
  encoding: 'utf8',
  signal: node.AbortSignal.timeout(5000),
});
```

Each major includes its own Undici types. To use several majors together,
install an npm alias such as `npm install node22@npm:@hostlib/node@22`
and import `node22/fs`. The running Node.js version is unchanged.

Each built-in entry re-exports the native module. The available paths follow
the `node:` declarations in the package's version of `@types/node`. Check
your Node version, platform and flags before using experimental APIs.

Keep related types and values together. File handles and streams typed by
a separate copy of `@types/node` can carry different unique symbols even
when their runtime objects are identical.

## Versions

Major and minor follow `@types/node`. The patch counts hostlib revisions. See `dist/versions.json` in the
installed package for the exact inputs used to generate its declarations.

## Avoid a runtime import

```ts
import type { GlobalThis } from '@hostlib/node/globals';

const host = globalThis as GlobalThis;
void host.process.version;
```

This assertion assumes the selected runtime. It preserves existing ambient
types. Use `Globals` for the host API alone. Neither type checks runtime support.

## License

The runtime and declarations use MIT. The package includes the original
Node.js documentation, DefinitelyTyped and Undici notices in `dist/LICENSES/`.
