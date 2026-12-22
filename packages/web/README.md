# @hostlib/web

Choose the browser environment for each module. Import `globals` for runtime
values and use `import type` for interfaces.

```ts
import { globals as worker } from '@hostlib/web/dedicated-worker';

worker.onmessage = (event) => {
  worker.postMessage({ received: event.data });
};
```

| Subpath | Use it for |
| --- | --- |
| `/window` | Pages with a document |
| `/dedicated-worker` | Direct messages to the creator |
| `/shared-worker` | Connections through message ports |
| `/service-worker` | Fetch events and clients |
| `/audio-worklet` | Registering audio processors |
| `/worker` | The combined Web Worker declaration set |

Prefer a specific worker profile. The combined profile includes APIs that
may be unavailable in the worker you deploy. Every profile returns the same
`globalThis` in a given realm. Feature detection is still necessary.
