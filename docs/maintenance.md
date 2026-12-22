# Maintaining hostlib

## Reproduce a release candidate

Use the Node version in `.node-version` and pnpm pinned in `package.json`.
Run from the repository root in a clean checkout on a host supported by workerd.

```sh
pnpm install --ignore-scripts --frozen-lockfile
pnpm test
pnpm check:generated
pnpm test:pack
```

Builds replace the tracked `apps/cli/dist` and `packages/*/dist` directories. Make edits in
`tools/generator`, package export maps or the input catalog. Run one build
at a time per checkout. The staging directory protects against ordinary
validation and rename failures. A process kill during the final renames
can leave backups under `packages/.stage-*`.

`check:generated` regenerates the packages in place. It fails for modified,
deleted or untracked outputs relative to the Git checkout. It establishes
reproducibility for the current inputs, not authorship of an earlier commit.
Require the GitHub `verify` check on the protected branch to enforce it.

`test:pack` compares two builds and the files installed from each tarball,
checks the package contents, compiles README examples and fixtures in four
compiler configurations, and executes the CLI and native entry points.
The browser tests check the ESM binding against the current realm. They do
not establish browser support across engines or versions.

## Source boundaries

The registry in `tools/generator/hosts.ts` ties each package to its adapter
and license. Each adapter returns one entry per public subpath. The emitter
matches these against package exports, validates references and type checks
the staged consumer before replacing outputs.

- **Web** runs the pinned TypeScript DOM lib generator from a temporary copy.
  The adapter reads the build script's syntax tree and copies the shared
  worker registration with the DedicatedWorker and Worker exposure sets.
  If upstream already registers dedicatedworker, it uses that registration.
  Check WebRef, MDN and other generator inputs together with the pinned revision.
- **Node** loads the declaration program from the installed `@types/node`
  entry point. Run the projection separately for each supported major.
  The catalog aliases `node22` and `node24` select older lines and resolve
  each line's own Undici dependency. Keep the default line stable within
  a major release of the library. Before switching defaults, preserve the
  old one as a versioned subpath and run the runtime probes on both.
  Every canonical `node:` module gets a subpath through the
  package wildcard. The adapter groups split module declarations, preserves
  CommonJS export assignments and rewrites module specifiers to relative
  declarations. Global augmentations target a private scope. The Undici
  declaration graph and license ship with the package. Consumers select
  ES2025 and ESNext.Disposable explicitly. The emitter removes upstream
  library directives from Node and Web. The isolation test compares global
  symbols, ambient modules and loaded libraries against an empty project.
- **Cloudflare** pairs workers-types and workerd by release suffix. The
  adapter converts ambient modules to external modules, probes actual global and native
  export names under the release compatibility date, and runs the emitted
  modules inside workerd. Keep the two versions together. Check the bundled
  upstream notice against the matching workerd release when upgrading.
- **CLI** indexes all profiles. Use `pnpm hostlib explain node/fs/promises readFile`
  to inspect declaration origins and reachable dependencies. Graph integrity
  checks detect broken references. Review signature changes in the generated
  files even when the set of reachable names stays the same.

A global access path and a native export can point to the same declaration.
Preserve both public access paths when the runtime provides them. Test
identity and type resolution separately. Never infer runtime availability
from the presence of a type name alone.

## What an upstream update can change

A reproducible build can still remove APIs. Inspect the declaration diff
before merging an update. Each host has a different boundary.

| Host | Changes picked up automatically | Changes requiring review |
| --- | --- | --- |
| Web | Members in existing profiles and new flavors with a matching GlobalScope interface | Ambiguous scopes, a changed build entry point, a different registration structure, or changes to the declaration file layout |
| Node | Canonical `node:` modules, nested paths, overloads and merged declarations in the active type program | New dependency packages beyond Undici, new kinds of global augmentation, package layout changes, or built-ins absent from the declarations |
| workerd | Standard globals and supported `cloudflare:*` module declarations | New ambient patterns, experimental declarations, deployment-specific flags, new declaration kinds, or a different module export structure |

For Web, compare the original declaration portion of each standard profile
with the pinned generator's baselines. Dedicated worker has its own exposure
tests because the current upstream revision has no dedicated worker baseline.

For workerd, inspect every `declare module` in the standard input on upgrade.
Native modules use `cloudflare/<name>`. The `assets:*` wildcard becomes a
type-only contract. The workers namespace exposes declared runtime values.
When a native module fails to load, compare the wrapper's error with the
native error and verify availability in the target deployment. Conversely, a runtime value
without a corresponding declaration is omitted. The runtime tests check the
selected names for identity. They do not establish that every runtime name
was selected or that every compatibility date behaves the same way.

The upgrade fixtures exercise a new nested Node module, reformatted and
reordered Web registrations, and Cloudflare namespace renames and merged
interfaces. They also exercise failures for unrecognized source structures.
The CI matrix also installs independently pinned releases in temporary
workspaces. Each job changes one host, confirms the resolved versions,
compares coverage and runs the complete consumer pack test. Reproduce
with `node tools/matrix.mjs web`, `node tools/matrix.mjs node` or
`node tools/matrix.mjs workerd`. Refresh the pins periodically.

## Reviewing coverage

Read `apps/cli/dist/coverage.json` or run `pnpm hostlib coverage`.
Every indexed record is emitted, aliased, transformed or explicitly excluded.
Unrecognized structures stop generation. Source lines identify overloads and
merged declarations. Review changes in `tools/contracts/exclusions.json`
against the runtime probe and TypeScript standard libraries. Standard tests require the exact exclusion list.

Web globals are enumerated from the original declaration tree. Worker modules
are checked against a separate compiler program built from the unmodified
upstream file. For Node, the verifier checks aliases and the sequence of
original statements in each emitted file, including internal support types.
The public index tracks type and value spaces separately. Nested declarations
contribute to their containing signature. `source:` records include implementation
dependencies, so a change there can leave the public API intact.

On pull requests CI compares the base and candidate snapshots. Inspect the
report for removals, changed declarations and newly excluded values. Fingerprints
detect source changes, including internal formatting. They do not establish
semantic compatibility. Runtime-only values without a declaration are never
invented as typed exports.

Use Biome on maintained sources. Regenerate emitted files instead of formatting
them in place. Original declaration text, upstream notices and source positions
are part of the verification contract. Consumer tests also run the generated
JavaScript and compile installed declarations with library checking enabled.

## Release policy

Version each npm package independently, starting at `0.1.0`. Before 1.0,
reserve patches for compatible fixes and bump the minor for additions or
breaking changes. From 1.0, bump the major for breaking changes and the
minor for compatible additions. Treat narrower parameter types, changed
overload resolution, removed paths and higher compiler requirements as
potential breaking changes. Document migrations before releasing.

Review the proposed versions and generated diffs on each release PR.
Release Please updates the package manifest and any corresponding version
records in the host and CLI. Release the CLI independently when its bundled
index changes. See [Publishing](publishing.md) for the first release and retries.

## Licensing

Keep the MIT banner on hostlib sources, tests and generated JavaScript.
Place it after a shebang. Use comment lines in shell scripts.
Keep YAML, JSON, lockfiles and verbatim third-party texts free of added banners.

For adapted declarations, identify the source and preserve upstream notices.
Use the copyright holder from the root `LICENSE` for hostlib's modifications
only. Mark adapted Web and workerd declarations with both MIT and Apache-2.0.
Point each header to the corresponding license files in the package.

pnpm includes the root MIT license in each tarball. The Apache license in `third_party/workerd/LICENSE` comes from the matching
workerd repository because its npm package omits the text. Keep upstream licenses
alongside generated declarations and verify the installed files before
publishing.

## Dependency automation

On GitHub, `.github/workflows/refresh.yaml` handles pushes by
`renovate[bot]` to `renovate/**`. It regenerates and tests the packages,
then commits only generated paths and pushes without force. A concurrent
branch update can reject the push. Rebuild against the new head in that case.
A failing generation leaves the dependency update for manual review.
The ordinary pull request workflow has read-only permissions.

Enable Actions and allow the bot to write to its update branches. For
unattended follow-up checks, configure `HOSTLIB_RENOVATE_TOKEN` with
repository contents write access. The fallback GitHub token can suppress
follow-up workflow runs. See [GitHub's triggering rules](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/trigger-a-workflow).
Do not give untrusted pull requests access to write credentials.

On a self-hosted forge, configure the Renovate operator to run the following
branch task in an isolated trusted runner with Node and pnpm. Restrict the
global command allowlist to this exact command and this repository. This
keeps regenerated files in Renovate's own commit. Use one writer per branch.

```json
{
  "postUpgradeTasks": {
    "executionMode": "branch",
    "commands": ["pnpm install --ignore-scripts --frozen-lockfile && pnpm test && pnpm test:pack"],
    "fileFilters": ["packages/*/dist/**", "apps/cli/dist/**"]
  }
}
```

Run the same drift check on every proposed merge on that forge. GitHub
Actions configuration alone does not enable CI on a separate Git server.

## Reviewing Node updates

Compare `pnpm hostlib list` and `pnpm hostlib explain node/fs/promises readFile`
across the update. Changes to module names, type and value spaces, merged
declarations and overload counts are checked against the input compiler
program. The pack test discovers modules independently, compares the original
and installed module properties, then imports every subpath in isolation.
The runtime check compares all native namespace keys and object identities
for built-ins supported by the running Node binary. An unavailable module
still ships so the build host cannot narrow the target release.

Keep declarations from separate projects nominally isolated. Check unique
symbol names and multiplicity across programs, and use real handles, signals
and streams from the same package in consumer tests. The CLI indexes declared
names. Export assignments can expose platform-specific members, so CLI
results alone cannot establish runtime support.
