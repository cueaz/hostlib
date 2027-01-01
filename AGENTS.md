# Working on hostlib

hostlib lets TypeScript files import host APIs without enabling a host for the
whole project. Start with the import a consumer would write. Check the
[README](README.md) and the affected package's examples before changing it.

## Start in the repository root

1. Check `git status --short`. Builds replace tracked output, so inspect any
   existing edits there first. Run one build or packaging pipeline at a time.
2. Use the Node version in `.node-version` and pnpm pinned by `packageManager`
   in `package.json`. The build Node version does not determine target support.
3. Run `pnpm install --ignore-scripts --frozen-lockfile --ignore-pnpmfile`,
   then `pnpm build`. Use a platform supported by workerd. PR checks need no
   publishing secrets. Use `--ignore-pnpmfile` when updating the lockfile too:
   `.pnpmfile.mjs` is only for packing. Do not disable it for pack or publish.
4. Trace a declaration with `pnpm hostlib explain node/fs/promises readFile`.
   Use `pnpm hostlib list` to inspect the profiles in the current build.

## Where to change behavior

| Task | Start here |
| --- | --- |
| Register a host or change an entry point | `tools/generator/hosts.ts`, `tools/generator/emit.ts`, package export maps |
| Resolve dependencies or isolate globals | `tools/generator/graph.ts`, `ambient.ts` and `ecmascript.ts` in the same directory |
| Project Node, Web or Cloudflare declarations | `tools/generator/node.ts`, `web.ts` or `workerd.ts` and the [source boundaries](docs/maintenance.md#source-boundaries) |
| Change CLI commands or project generation | `apps/cli/src/` and `tools/generator/profile.ts` |
| Investigate a missing API | `tools/generator/inventory.ts`, `apps/cli/dist/coverage.json` and the [coverage guide](docs/maintenance.md#reviewing-coverage) |
| Change upstream selection or versioning | `tools/release/upstream.ts`, `lifecycle.ts`, `plan.ts` and `authored.ts` in the same directory |

Edit the source and run `pnpm build`. Never hand-edit `packages/*/dist`,
`packages/node/lines` or `apps/cli/dist`. Review and include all affected
outputs together. A single host change can also change the CLI's bundled index.

## Design decisions to preserve

- **Scope goes both ways.** With DOM enabled, a dedicated worker's
  `globals.document` must still fail to type-check. In an ES-only project,
  importing the page entry must never make bare `document` available.
  Test both cases. Module-local declarations are valid.
- **One public `Globals` type per profile.** Keep imported `globals` and
  generated local bindings consistent. Discover standard names in a clean
  ECMAScript program and filter by the consumer's libraries. Exposing all
  of `typeof globalThis` would leak unrelated ambient declarations.
- **Runtime identity matters.** Preserve both global and native module paths
  when the host provides them. Check identity in the target runtime. Keep
  profiles independently importable so loading one never reads another
  profile's globals. Imports cannot switch realms or enable runtime flags.
- **Generate the full declaration graph.** Preserve overloads, merged symbols
  and nominal identity. Pass a real `FileHandle` between APIs in a consumer
  test. Comparing exported names alone misses incompatible copies of a type.
  Never drop a target API just because the build runtime lacks it.
- **Prove where a change came from.** Compare each output with its own
  upstream input. If upstream adds `null` to a return type, carry it through
  and report the impact. Unexpected differences and unknown source shapes
  must fail visibly. Fix the adapter and add a fixture before considering
  an [exclusion](tools/contracts/exclusions.json).
- **Keep support data-driven.** Derive Node lines from the official schedule,
  Web profiles from the pinned DOM generator and workerd profiles from the
  paired runtime and declarations. Keep explicit user flags and dates intact.
  Follow the [release policy](docs/maintenance.md#release-policy) for each host.

## Choose checks by change

| Change | Run from the root |
| --- | --- |
| Focused regression | `node --test test/isolation.test.ts` (substitute the affected file) or `pnpm test:watch` |
| Authored code | `pnpm test` rebuilds, type-checks, runs Biome and executes unit tests |
| Shipped APIs, CLI, exports or executable README examples | `pnpm test:pack` after the build to exercise installed tarballs |
| Host adapter or upstream resolution | `node tools/matrix.ts web`, `node tools/matrix.ts node` or `node tools/matrix.ts workerd` for affected hosts |
| Shared generator or release logic | Run all three matrices and the [local release rehearsal](docs/publishing.md#rehearsal) |
| Dependencies or Actions | Follow the [supply chain checks](docs/maintenance.md#supply-chain-checks) and [licensing rules](docs/maintenance.md#licensing) |

Focused Node tests skip type checking. For API changes, inspect the coverage
diff with `BASE=$(git rev-parse HEAD) node tools/release/compare.ts --base`
before committing. For a branch diff, use the PR base commit SHA instead.

The matrices copy files listed by `git ls-files`. Untracked additions are
omitted and unstaged deletions can break the copy. Use a disposable checkout
if the working index must stay untouched. Web and workerd need full history
to replay previous inputs. Node rehearses lifecycle transitions locally.

Run `pnpm check:generated` on a clean candidate checkout. It compares against
Git, so intentional staged or unstaged output changes also trigger failures.
Never discard changes to make this check pass.

## Review and handoff

- Use TypeScript ESM, explicit relative extensions, `node:` built-ins and
  type-only imports. Prefer const arrow functions and `node:test`. Follow
  `.editorconfig` and `biome.json`. Keep automation in TypeScript where possible.
- Keep consumer examples in package READMEs and operational details in
  [maintenance](docs/maintenance.md). Link existing guidance instead of
  duplicating procedures. Keep machine-specific configuration out of the repo.
- Use lowercase Conventional Commits. The [release workflow](docs/publishing.md#maintainer-changes)
  reads commit intent. Use [PR checks](.github/workflows/check.yaml) for
  validation. A push to main can publish packages.
- In the PR, show the affected import, expected behavior, compatibility impact
  and checks run. Distinguish simulated transitions from actual runtime tests.
