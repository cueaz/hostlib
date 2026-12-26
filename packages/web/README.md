# @hostlib/web

Import browser and worker APIs without adding `DOM` or `WebWorker` to your TypeScript `lib`.

## Why use it?

A page and a service worker can share a project, but only the page has a
`document`. With the DOM library enabled, an accidental `document` reference
in the worker can pass type checking. With `@hostlib/web`, each file imports
a typed view of the environment it runs in. The editor offers `page.document`
and `worker.clients` in the right places.

## Install

```sh
npm install @hostlib/web
```

Use ESM and a TypeScript module resolver that supports package exports.
To catch bare globals such as `document` too, start with
`"lib": ["ES2024"]` and `"types": []` in your compiler options.
You can keep the DOM library during migration. Its globals will remain
visible throughout the project.

## Usage

### Register a service worker from a page

```ts
import { globals } from '@hostlib/web/globals/window';

if ('serviceWorker' in globals.navigator) {
  await globals.navigator.serviceWorker.register('/sw.js', { type: 'module' });
}
```

### Take control of open pages after activation

In the worker entry point that builds to `/sw.js`, use the service worker
profile. TypeScript infers the event type from `'activate'`.

```ts
import { globals } from '@hostlib/web/globals/service-worker';

globals.addEventListener('activate', (event) => {
  event.waitUntil(globals.clients.claim());
});
```

### Accept a document from the caller

A type-only import adds no JavaScript to the output.

```ts
import type { Document } from '@hostlib/web/globals/window';

export const readTitle = (page: Document) => page.title.trim();
```

## Choose a profile

| Import path | APIs to look for |
| --- | --- |
| `@hostlib/web/globals/window` | `document`, `history`, page events |
| `@hostlib/web/globals/dedicated-worker` | `postMessage`, `onmessage` |
| `@hostlib/web/globals/shared-worker` | `onconnect` and message ports |
| `@hostlib/web/globals/service-worker` | `clients`, `registration`, fetch events |
| `@hostlib/web/globals/audio-worklet` | `registerProcessor`, `AudioWorkletProcessor` |
| `@hostlib/web/globals/worker` | The combined Web Worker declaration set |

Prefer the specific profile when you know the worker kind. The combined
set includes APIs that may be unavailable in your worker.

Each profile exports `globals` and its `Globals` type. At runtime `globals`
is the current realm's `globalThis`. Importing a profile cannot create a
worker or add browser features. Check availability in your target browsers.

## Versions

The package uses semantic versions. Compatible API additions get a minor
release. A new browser release does not change installed declarations.
Commit your lockfile to share the same snapshot across development and CI. See `dist/versions.json` in the
installed package for the exact inputs used to generate its declarations.

## Avoid a runtime import

```ts
import type { Globals } from '@hostlib/web/globals/window';

declare const globalThis: Globals;
void globalThis.document.title;
```

This module-local declaration assumes the selected runtime. `Globals` includes ECMAScript
values available in your TypeScript libraries and the selected host APIs.

## License

The JavaScript runtime uses MIT. The TypeScript declarations are adapted
from TypeScript-DOM-lib-generator under Apache-2.0. See `LICENSE` and
`dist/LICENSES/dom.txt` in the package.
