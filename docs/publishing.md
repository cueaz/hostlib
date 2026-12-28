# Publishing hostlib

## First publication

Use a successful main-branch **check** run. Download its candidates artifact.
Keep that commit on main until the initial registry check completes. Publish
only the RC tarballs for new names in `bootstrap/` exactly as downloaded using an npm account with
access to the names and 2FA enabled.

| npm package | First tarball | Version policy |
| --- | --- | --- |
| `@hostlib/node` | `node.tgz` | Node types major and minor, independent patch |
| `@hostlib/web` | `web.tgz` | SemVer for the Web API snapshot |
| `@hostlib/workerd` | `workerd.tgz` | Workers Types major and date, independent patch |
| `@hostlib/unplugin` | `unplugin.tgz` | Independent SemVer for bundler adapters |
| `@hostlib/cli` | `cli.tgz` | SemVer for the CLI and its bundled index |

Use `npm publish ./bootstrap/node.tgz --access public --tag next` and repeat
for the other new names. The workflow compares each RC byte-for-byte
and publishes the stable releases through OIDC. It also handles
the remaining Node tarballs with maintenance tags. Never publish an older
major using the default tag.

Configure [npm trusted publishing](https://docs.npmjs.com/trusted-publishers/)
once on each npm name for GitHub Actions, the owner and repository in the
manifest, workflow `release.yaml`, and no environment. Enable publication. Register only the new names.
New trusted publishers need their first OIDC publish within two days. The
next scheduled run starts within eight hours under normal scheduling.
Use **Run workflow** with `retry` to start immediately if necessary.
Allow GitHub Actions to create signed commits on main and create
releases. A ruleset requiring human approval on every push blocks this path.

## Routine operation

The scheduler checks Node at 01:17 UTC, Web at 09:17 and workerd at 17:17.
An additional authored run at 05:17 UTC retries the plugin independently of host updates.
Manual runs default to `verify`, which exercises the build and runtime
matrix with publication and repository writes disabled. Choose `retry`
to resume an unfinished batch. Set the repository
variable `HOSTLIB_RELEASES` to `paused` for maintenance. Remove it to resume.

A missing first version waits for the maintainer. An existing version must
match the tested archive byte for byte. After bootstrap, each scheduled host retries its outstanding versions
before taking new inputs. A manual retry considers all hosts. Do not move or
recreate version tags. The scheduler uses finalized GitHub release tags as
its completion record.

The resolver selects stable non-deprecated registry releases at least
48 hours old. It pins the Microsoft DOM generator by commit, pairs the
Workers packages by date and patch, and tracks Node lines independently.
The DOM revision also selects its tested browser compatibility data and
WebIDL from its own package-lock.json. Both packages must independently
satisfy registry age and deprecation checks. Other DOM inputs advance
independently. A missing or regressing pin stops the run.

The compiler compares the previous and candidate declarations. A signature
change that matches both upstream fingerprints is reported separately from
projection drift. An uncertain change fails closed. Inspect the failing run and submit a reviewed migration
when a change cannot be classified safely.

An empty plan never publishes packages. For a publication,
check record, each publish job and finalize. The prepare summary lists
candidates and potential consumer incompatibilities, not completed releases.

Read-only jobs build, pack, install and test the candidates. The record job
applies the patch only to the Git index. It validates the staged objects
from the original checkout, then sends additions and deletions from that
tree to GitHub's `createCommitOnBranch` mutation. GitHub signs as the app
behind the job token. No personal token or signing key is needed.
The mutation requires main to match the tested SHA. Before releasing the
commit SHA to downstream jobs, record verifies the parent, Git tree and
GitHub signature. If the response is lost, inspect main before retrying.
GitHub may already have written the commit.

To exercise signing without a package release, dispatch `attest` on main.
It runs the package and runtime checks and creates one signed commit with
the same tree. It never publishes packages or creates tags. Use `verify`
for a read-only rehearsal.

The publish and finalize jobs fetch the standalone TypeScript entry point
at the workflow commit over the GitHub API. They run it outside the
candidate directory without checking out the project. Only the publish
job receives OIDC permission. It checks archive metadata, publishes
missing versions and verifies SHA-512 and the downloaded bytes. GitHub
releases follow successful verification. One workflow runs at a time.
A later run starts from the new head if main moved during verification.

## Maintainer changes

Every push to main checks that the generated files match a clean build.
For each package and Node line, the workflow compares its manifest and
distribution with the last tagged version. It skips coverage reports,
documentation, tests and changes whose final diff is empty. Commit sources
and generated files together. The strongest conventional commit touching
those paths since the tag determines the bump.

For `@hostlib/unplugin`, commit the adapter source, declarations and build
configuration. The pack step compiles the JavaScript. Changes to its direct
dependency pins in the workspace catalog trigger a patch when no stronger
change applies. A plugin-only release leaves the CLI version alone.

Web, CLI and unplugin stay on 0.x until a maintainer explicitly sets
1.0.0 in the individual package manifest on main. No commit prefix,
breaking change footer, upstream type change or Node retirement can make
that transition. The release bot rejects a proposed 0.x to 1.x patch.

| Commit | Web, CLI and unplugin on 0.x | Node and workerd |
| --- | --- | --- |
| `fix`, `perf`, `revert` | patch | patch |
| `feat` | patch | patch within the upstream line |
| `!` or a breaking change footer | minor | explicit migration required |

For a breaking migration across aligned lines, set the affected manifest
versions and maintenance entries in `packages/node/versions.json`, including
the CLI version for the bundled index, then run `pnpm build`. The patch
number on an aligned line identifies a hostlib revision and cannot signal
a breaking change. Document the migration before merging.

Ordinary host bumps also refresh the CLI index and increment its patch
unless the CLI already needs a larger bump. The same workflow builds and
publishes both maintainer and upstream changes. No release-please PR is
required. Scheduled jobs also check for missed maintainer changes before
resolving new dependencies. Use `authored` to rerun version selection.
Use `retry` for versions already recorded in the repository.

## Rehearsal

Run `HOSTLIB_CANDIDATES=dist/artifacts pnpm test:pack`, followed by
`node test/release.ts dist/artifacts`. The latter executes the publishing
step against local registry and GitHub fixtures without network writes.
