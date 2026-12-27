# @hostlib/unplugin

Avoid a separate JavaScript request when lazy routes share only a hostlib globals import.

Suppose both the search page and the settings page use this import.

```ts
import { globals as page } from '@hostlib/web/globals/window';
```

A bundler can put that one-line module in its own chunk. Check the network
waterfall on the first visit to either page. If the browser already fetches
just the route, there is usually nothing to save.

## Install

```sh
npm install -D @hostlib/unplugin
```

Keep your host package and application imports as they are. For Vite, add
the plugin to your production build in `vite.config.ts`.

```ts
import hostlib from '@hostlib/unplugin/vite';
import { defineConfig } from 'vite';

export default defineConfig({ plugins: [hostlib()] });
```

For Rollup, Rolldown, esbuild, webpack, Rspack or Bun, import the matching
adapter from `@hostlib/unplugin/rollup`, `/rolldown`, `/esbuild`, `/webpack`,
`/rspack` or `/bun` and add `hostlib()` to the build's plugins array.

## Check what will change

```ts
hostlib({
  dryRun: true,
  include: (id, specifier) =>
    id.includes('/routes/') && specifier.startsWith('@hostlib/web/'),
  onDecision: ({ id, specifier, reason }) => console.log(reason, id, specifier),
});
```

Remove `dryRun` to apply the changes. The callback covers parsed static
profile imports considered by the plugin. It does not inventory the whole
module graph.

Each importer gets its own virtual copy of the verified globals module.
This keeps the imported binding intact, even in a cycle. The bundler still
decides where to put the code. Other shared dependencies can keep a chunk
alive, and parallel requests can make the latency difference negligible.

Use this only where Node and the bundler resolve the same unmodified hostlib
package and the realm's `globalThis` stays stable. Exclude aliases, mocks,
externals and custom loaders with `include`. Restart watch builds after
upgrading a host package. Vite development mode is unchanged.

Only static named `globals` imports in application JS, JSX, TS and TSX are
eligible. Namespace imports, re-exports, dynamic imports, native modules,
query IDs and files in `node_modules` are left alone. Type checking uses the
original source. Remove the plugin to restore ordinary bundling.
