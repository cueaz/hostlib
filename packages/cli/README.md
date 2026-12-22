# @hostlib/cli

Find a platform API before choosing an import. Run the installed binary with
Node.js 24.11 or newer.

```sh
hostlib list
hostlib find Request
hostlib explain node/fs/promises readFile
hostlib diff web/dedicated-worker web/service-worker
```

Use `explain` to trace a name to its declarations and dependencies.
The diff compares global names only. Two environments can expose the same
name with different signatures or behavior. The CLI reads the manifest
bundled with its release, so use the same revision as your host packages.
