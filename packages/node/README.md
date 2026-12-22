# @hostlib/node

Use selected Node.js APIs without adding Node globals to every TypeScript file.

```ts
import { Buffer } from '@hostlib/node/buffer';
import { readFile } from '@hostlib/node/fs/promises';

export const asBase64 = async (path: string) => {
  const bytes: Buffer = await readFile(path);
  return bytes.toString('base64');
};
```

- `/buffer` exports the native `Buffer`, `isAscii`, `isUtf8`, `transcode`,
  `constants`, `kMaxLength` and `kStringMaxLength`.
- `/fs/promises` exports `readFile`. Use a path, Buffer or file URL.
  The declarations currently exclude open file handles and abort signals.
- `/globals` exposes `globals.Buffer`, `globals.process.cwd()` and
  `globals.process.version`.

The imports preserve native object identity and errors. Check your Node
version before using newer options such as a caller-provided read buffer.
