# hostlib

Pin the APIs your TypeScript project targets and catch changes in CI.

## Why use it?

Moving code from a dedicated worker to a service worker changes which
globals you can use. The CLI lets you check those differences before
editing imports or changing your TypeScript configuration. It reads a
bundled index, so you can inspect all profiles without installing the
individual runtime packages.

## Install

Use Node.js 24.11 or newer. Install the CLI as a development dependency.

```sh
npm install --save-dev hostlib
```

## Usage

### Keep a local API snapshot

Use direct package imports for everyday development. Generate a snapshot
when you need a reviewable copy of a specific environment in your repository.
Node and Web snapshots come from the packages installed in your project.

```sh
npm install -D @hostlib/node@24 @hostlib/web
npx hostlib generate node --version 24
npx hostlib generate web --profile service-worker
npx hostlib check node --version 24
```

The Node version must match your installed package. For multiple versions,
install aliases like `npm install -D hostlib-node22@npm:@hostlib/node@22`.
The CLI prefers the matching alias when you pass `--version 22`.
Names such as `node/v22/fs` in the index identify profiles for `explain`
and `diff`. Import `@hostlib/node/fs` from the chosen major or use
`hostlib-node22/fs` with that alias. Web accepts the final segment of a Web profile
from `hostlib list`. The defaults are the installed package's current Node
line and the Window profile. The output directories default to
`hostlib/node` and `hostlib/web`. Install a generated package locally with
`npm install ./hostlib/node` and import `local-node-api/fs/promises` or
`local-node-api/globals`. The Web package exposes `local-web-api/globals`.

To share one target between developers and CI, put the settings in
`hostlib.json` at the project root.

```json
{ "host": "node", "version": 24, "out": "api/server" }
```

Run `npx hostlib generate`, commit the directory including its hidden
checksum file, and run `npx hostlib check` in CI. The check regenerates into
a temporary directory and exits unsuccessfully on missing, modified or
stale output. Generation refuses to overwrite unmanaged or edited files.
Move those files aside before regenerating.

### Find the right import

```sh
npx hostlib find clients
```

```text
@hostlib/web/globals/service-worker  globals.clients
```

The first column gives the import path. The second tells you to access
`clients` through the module's `globals` object. Other results can identify
a named value export or a type.

### Compare worker environments

```sh
npx hostlib diff web/globals/dedicated-worker web/globals/service-worker
```

Lines starting with `-` show globals unique to the first profile. Lines
starting with `+` show globals unique to the second. The comparison checks
names only. Two APIs with the same name can have different signatures.

### Trace a declaration

```sh
npx hostlib explain node/fs/promises readFile
```

The output lists the source package, declaration locations and direct
dependencies, including `FileHandle`. It also counts the declarations
reachable through those dependencies.

### List profiles and sources

```sh
npx hostlib list
npx hostlib --version
npx hostlib versions
```

`--version` prints the CLI version. `versions` prints JSON with each indexed
package version and its upstream inputs, including the Worker compatibility date.

Use the profile names printed by `list` as arguments to `diff` and
`explain`. The index describes the CLI release. It does not inspect your
installed packages or detect runtime features in your deployment.

### Check an upgrade

Save a snapshot before upgrading the CLI. After the upgrade, compare that
file with the new bundled declarations.

```sh
npx hostlib coverage > before.json
npm update hostlib
npx hostlib compare before.json
```

The JSON report lists additions, removals, changed declarations and
exclusions. To compare two saved files, pass the newer file as the second
argument. Each snapshot records source lines, a declaration fingerprint
and the reason for each exclusion. For example, a Worker binding can have
a type declaration even though the selected runtime has no matching value.

A changed fingerprint warrants review. It includes overloads and nested
members, so an edit to a member changes its containing interface. Formatting
and comments inside a declaration can also change the fingerprint.
Run your type checks to determine the impact on your code.

### Generate a Worker profile

The profile command needs the optional TypeScript and workerd peers.
Install the versions listed in the CLI's peer dependencies. Use the same
compatibility date and flags as your deployment.

```sh
npm view hostlib peerDependencies
npm install -D typescript workerd
npx hostlib generate workerd --date 2025-05-01 --flag nodejs_compat --out ./worker-api
```

Repeat `--flag` for additional flags. Use the same arguments with
`hostlib check workerd` for CI. Without an explicit date the CLI looks for
`wrangler.json`, `wrangler.jsonc` or `wrangler.toml` in the current directory.
Install Wrangler in that project to read its date and flags. Select a named
environment with `--env production` or a file with `--config <path>`. Explicit
flags replace the configured list. When no config exists, the default is
the pinned date printed by `hostlib versions`.
From the parent directory, import `globals` from `./worker-api/globals.js`
and native modules from paths such as `./worker-api/cloudflare/sockets.js`.
The output includes `coverage.json` and `versions.json`.

For a preview of experimental declarations, run
`npx hostlib workerd --experimental --out ./preview-api`. The experimental
schema is independent of date and flag selections. The CLI checks runtime
values against the installed workerd binary at its latest supported date.
Some hosted services require deployment to test.

## License

The CLI uses MIT. Generated projects include their own license texts.
Keep those files with the generated code when redistributing it.
