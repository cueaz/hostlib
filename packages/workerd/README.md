# @hostlib/workerd

Write a Cloudflare Worker with explicit globals and native module imports.

```ts
import { WorkerEntrypoint } from '@hostlib/workerd/cloudflare/workers';
import { globals } from '@hostlib/workerd/globals';

export default class Greeting extends WorkerEntrypoint<{ GREETING: string }> {
  override async fetch() {
    return new globals.Response(this.env.GREETING);
  }
}
```

Set the `GREETING` binding in your deployment. The class requires a runtime
that provides `cloudflare:workers`. The globals profile targets workerd with
the compatibility date matching its pinned release and no extra flags.
Check your own compatibility date and flags before deploying.
