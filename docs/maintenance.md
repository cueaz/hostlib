# Maintaining hostlib

## Reproduce a release candidate

Use the Node version in `.node-version` and pnpm pinned in `package.json`.
Run from the repository root in a clean checkout on a host supported by workerd.

```sh
pnpm install --ignore-scripts --frozen-lockfile --ignore-pnpmfile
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

## Run focused tests

Use `pnpm test:unit` to run all test files without rebuilding or
`pnpm test:watch` to watch them. Node runs up to four files concurrently
and gives each test 30 seconds unless it declares a different timeout.

```sh
node --test test/supply.test.ts
node --test --test-name-pattern="declaration graph" test/generator.test.ts
node --test --test-rerun-failures=node_modules/.last-failures "test/*.test.ts"
```

Repeat the last command to rerun failures. Use `pnpm test` for the full
build, type check, lint and test run. Native TypeScript execution strips
types, so a focused run alone does not type-check the project.

## Supply chain checks

The workspace requires a 48-hour minimum age and rejects trust downgrades.
The sole exception, `undici-types@6.21.0`, comes from the Node 22 line
and predates trusted publishing. Its exact SHA-512 is checked separately.
Remove the exception and digest together once that line stops using it.
Installation scripts are disabled in CI. The workerd hook is inventoried
but never enabled.

Run `BASE=$(git rev-parse HEAD) node tools/supply.ts` after updating the
lockfile. The check reports changes across all locked platforms and scans
the installed dependency graph on the current platform for lifecycle
scripts and native files. Review the upstream package before changing
the allowlist. Run `node tools/actions.ts` to check external action pins
against their upstream release tags. Use the canonical one-line format
`uses: owner/repo@<full SHA> # vX.Y.Z`.

The DOM generator runs with a temporary copy of its dependency closure,
a minimal environment and Node permissions scoped to that directory.
Only the generated directory is writable. On hosted Linux runners the
build, unit tests and packaging run in a separate network namespace with
no external interfaces. A privileged launcher creates the namespace and
drops to the runner UID and GID before executing Node. Installs and
upstream queries stay outside. Local Node permissions alone do not
provide a network sandbox.

The candidates artifact includes `sha256.json` with input, installed
package tree, generated file and tarball hashes. Package trees include
platform binaries, so compare installed hashes on like platforms. This
inventory is diagnostic and carries no independent signature.

## Source boundaries

The registry in `tools/generator/hosts.ts` ties each package to its adapter
and license. Each adapter returns one entry per public subpath. The package emitter resolves
entries against the export map. Web declarations sit beside their runtime
files so the CLI can follow Node's resolved path even for a new wildcard
profile. Package builds and local workerd generation both use
`tools/generator/projection.ts` to validate references, reject conflicting
outputs and type-check the staged consumer before replacing any files.
Runtime probes remain specific to the target host.

- **Web** runs the pinned TypeScript DOM lib generator from a temporary copy.
  The adapter reads the build script's syntax tree and copies the shared
  worker registration with the DedicatedWorker and Worker exposure sets.
  If upstream already registers dedicatedworker, it uses that registration.
  Check WebRef, MDN and other generator inputs together with the pinned revision.
- **Node** loads the declaration program from the installed `@types/node`
  entry point. Run the projection separately for each supported major.
  The active major ships from `packages/node/dist`. The catalog aliases
  in `packages/node/versions.json` produce complete, independently packed
  trees in `packages/node/lines/<major>`. Each uses its own Undici.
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
  export names under the pinned compatibility date, and runs the emitted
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
The Web and workerd matrix jobs replay the preceding distinct input set
from first-parent history using the current generator. Use a full checkout
for `node tools/matrix.ts web` and `node tools/matrix.ts workerd`.
The Node job runs `node tools/matrix.ts node` in a disposable repository.
It promotes a real upstream major, validates the staged changes, installs
the packed releases, rehearses publication and retires older majors.
The test clock is synthetic. It cannot publish to npm.

## Reviewing coverage

Read `apps/cli/dist/coverage.json`.
Every indexed record is emitted, aliased, transformed or explicitly excluded.
Unrecognized structures stop generation. Source lines identify overloads and
merged declarations. Review changes in `tools/contracts/exclusions.json`
against the runtime probe and TypeScript standard libraries. The static list covers
exceptions requiring manual review. For workerd classes with an identical
emitted type and unavailable constructor, each test run checks the name
directly in the native global object. The full list remains in coverage.json.
A previously available constructor disappearing stops publication.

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

The upstream synchronizer versions each affected package once. It compares
the old and candidate inputs, profiles, declaration statements and exported
symbols. Optional interface additions undergo bidirectional TypeScript
assignability checks. The source inventory hashes merged declarations in order.
For Node, the release check reconstructs the source signature before and
after a change, accounting for the ambient declare modifier. For Web and
workerd globals it hashes the input declarations again from the generated
module and checks the generated bindings, exports and facade. Reordering
unrelated globals does not alter an overload group.

The workflow reports potentially breaking source changes even when hostlib
faithfully reproduces them. Missing APIs, unverified exclusions, unexplained
signature changes and facade drift stop publication. Web increments its major
for potentially breaking upstream signatures, minor for additions and patch
for compatible refreshes. Node follows the major
and minor of `@types/node`. Workerd follows the Workers Types major and
release date. Each new upstream line starts at patch zero. Hostlib owns
subsequent patches. The public CLI tracks changes to its bundled index. Internal release comparisons run from `tools/release/compare.ts`.

The [Node release calendar](https://github.com/nodejs/Release/blob/main/schedule.json)
determines the supported lines in UTC. Alpha and future lines wait for
their start date and eligible stable declarations. Current, active LTS and
maintenance releases participate in the same install and runtime checks.
An LTS transition alone does not mint an npm version. The daily Node run
tests the recorded majors even when there are no changes.

After the last supported day, the sync removes the alias, catalog pin,
generated line and CLI profile together. Removing CLI profiles requires a
major CLI release. Published npm versions and tags stay available. Missing
schedule data for an installed major blocks retirement. The build toolchain
is pinned separately in `.node-version` and reused for privileged release
steps. Its version does not select the supported runtimes.

The standard Worker profile uses the paired runtime release date with no
flags. Explicit CLI profiles retain their requested compatibility settings.

For maintainer changes, run `pnpm build` and commit the generated files with
the implementation. Use a conventional commit describing the shipped change.
The [release workflow](publishing.md#maintainer-changes) calculates versions
on main. Keep explicit version edits for reviewed migrations.

## Licensing

Keep the MIT banner on hostlib sources, tests and generated JavaScript.
Place it after a shebang.
Keep YAML, JSON, lockfiles and verbatim third-party texts free of added banners.

Release adapted declarations under their source license, including hostlib's
edits. Preserve upstream copyrights and identify the transformation, source
version and package-relative license paths. Node.js declarations use MIT.
Web and workerd declarations use Apache-2.0. Their npm packages declare
`(MIT AND Apache-2.0)` because they also contain MIT JavaScript.

The package root contains hostlib's MIT `LICENSE`. The generated tree owns
`LICENSES/` so a staged rebuild replaces declarations and notices together.
The CLI carries the workerd license for profiles it generates locally.

Before approving a license change, compare the matching upstream source,
its package metadata, notices and the packed files. Update the reviewed
digests in `test/licenses.test.ts` only after checking the changed terms.
Review the embedded workerd header separately in `tools/generator/workerd.ts`.
The release job checks the vendored workerd license against the exact runtime
tag because the npm archive omits it. Additional root notices require review.

## Dependency automation

The scheduled release workflow owns host inputs. Renovate handles unrelated
tooling. Keep the registry resolver, patch validation and host inputs in sync
when adding a dependency. Release jobs operate on the GitHub main branch.
Use the same verification gates on mirrors. The workflow does not write
to other remotes.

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
