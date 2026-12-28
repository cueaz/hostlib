# @hostlib/cli

Find the right TypeScript import for a runtime API and generate typed entry points for your project.

## Find the right import

Can a service worker use `clients`? Which Node.js module exports `FileHandle`?
Search the bundled declaration index without installing each host package.

```sh
npx @hostlib/cli find FileHandle
npx @hostlib/cli find clients --json
npx @hostlib/cli list
npx @hostlib/cli explain node/fs/promises readFile
npx @hostlib/cli diff web/globals/dedicated-worker web/globals/service-worker
```

Append `--json` to `find`, `list` or `diff` for scripts.
`diff` compares global names. A shared name does not guarantee compatible
signatures or runtime support. `versions` prints the exact package versions
indexed by this CLI. Use `--version` for the CLI itself.

## Set up a project

Use Node.js 24.11 or newer. Install the CLI and the libraries you target.

```sh
npm install -D @hostlib/cli @hostlib/web @hostlib/node@24
npx hostlib generate web --profile service-worker
npx hostlib generate node --version 24
```

The generated `hostlib/web/globals.mts` and `hostlib/node/globals.mts` refer
to the types installed in your project. Only a local reference to
`globalThis` remains at runtime. Neither entry point installs globals or
polyfills missing APIs.

```ts
import { globals as worker } from './hostlib/web/globals.mjs';

await worker.clients.claim();
```

Use an ESM TypeScript project with `module: "nodenext"` and a matching
runtime. For strict isolation, use `types: []` and only ECMAScript libraries.
The generated `Globals` includes the selected host and ECMAScript globals.

Web defaults to Window. Pass the final segment of a Web profile from
`hostlib list` to select another environment. Node defaults to the installed
major. For multiple majors, install an alias such as
`npm install -D hostlib-node22@npm:@hostlib/node@22` and use `--version 22`.
Give each target a separate directory with `--out`.

Use `--snapshot` on Node or Web to vendor the declarations, runtime modules
and license texts instead of referencing installed types. The resulting
private package exposes `./globals` and, for Node, the built-in module paths.

## Detect drift in CI

Save one target in `hostlib.json` to run without arguments.

```json
{
  "host": "web",
  "profile": "service-worker",
  "out": "hostlib/web"
}
```

```sh
npx hostlib generate
npx hostlib check
```

Commit the entire generated directory, including `.hostlib.sha256`.
`check` exits with an error for missing, modified or stale output.
`generate` refuses to replace unmanaged directories or local edits.
Use the same options for both commands.

## Generate a Cloudflare Workers profile

Install the optional peers locally alongside the CLI. Pin the dependency
versions in your lockfile for reproducible output.

```sh
npm install -D @hostlib/cli typescript workerd
npx hostlib generate workerd --date 2025-05-01 --flag nodejs_compat
npx hostlib check workerd --date 2025-05-01 --flag nodejs_compat
```

Import from `./hostlib/workerd/globals.js` or the generated `cloudflare/`
modules. To use a Wrangler deployment profile, install Wrangler in your
project and run `npx hostlib generate workerd --config wrangler.toml --env staging`.
The CLI reads the compatibility date and flags. Use Wrangler's `types`
command for binding-specific `Env` declarations. An explicit date without a
config selects standalone generation. Use `--experimental` for an experimental
profile without deployment settings.

## License

MIT. Preserve the accompanying license files when sharing generated snapshots.
