# Publishing hostlib

The private workspace has four independent npm releases.

| Directory | npm name | Git tag example | Candidate |
| --- | --- | --- | --- |
| packages/cli | hostlib | hostlib-v0.1.0 | cli.tgz |
| packages/web | @hostlib/web | web-v0.1.0 | web.tgz |
| packages/node | @hostlib/node | node-v0.1.0 | node.tgz |
| packages/workerd | @hostlib/workerd | workerd-v0.1.0 | workerd.tgz |

Release Please reads conventional commits affecting each package directory.
Keep generated outputs in the commit that changes the API. Check the proposed
version, changelog, package metadata and generated API diff before merging.
For the initial release the manifest starts at 0.0.0 and the initial version
is 0.1.0. Never publish the workspace root.

## First publish

1. Confirm npm ownership and write access to the unscoped name and the
   organization. Enable GitHub Actions and allow Actions to create release
   PRs. Set the repository variable `HOSTLIB_RELEASES` to `bootstrap`.
   Leaving the variable unset disables release jobs.
2. Push a qualifying change to main. Review and merge the release PR for each
   package. The release workflow creates a draft and tag, verifies the tagged
   commit, and uploads an artifact named `candidates-<release-id>-<attempt>`.
   In bootstrap mode a push stops before npm publication.
3. Download the artifact for that draft. Check the tag, commit, package
   name and version. Publish **only the matching tarball** from the table,
   using an authenticated npm account with 2FA. For example, run
   `npm publish ./web.tgz --access public` for a Web release.
   [Staged publishing](https://docs.npmjs.com/staged-publishing/) also works
   with maintainer approval. Staging a new package creates a public placeholder.
4. Run the release workflow on main with the draft's numeric `release_id`.
   Bootstrap mode on a manual run verifies the existing registry bytes and
   finalizes the draft. A missing registry version fails without publishing.
5. Before the next release, configure [npm trusted publishing](https://docs.npmjs.com/trusted-publishers/)
   for each package using the owner and repository from its `repository.url`,
   workflow `release.yaml` and permission to publish. Leave the environment blank.
   Complete the first OIDC publication within two days of creating each
   configuration. An expired configuration must be recreated. Switch
   `HOSTLIB_RELEASES` to `publish` when all affected packages are ready.

## Subsequent releases

Merging a release PR triggers verification and publication. The publishing
job has OIDC permission and read-only repository access. It downloads the
verified candidate and checks its manifest and tag. It runs no checkout
or project scripts. The registry version must match the archive's SHA-512
integrity and byte contents before the draft becomes public.

If publication or finalization fails, inspect the draft and dispatch the
same numeric ID on main. A matching registry version is reused. A different
archive at the same version stops the job. Resolve the discrepancy and
issue a new version if needed. Never move a published tag. If a batch fails,
resume each remaining draft separately.

For a local rehearsal, run `HOSTLIB_CANDIDATES=dist/candidates pnpm test:pack`.
Then run `bash test/release.sh dist/candidates` to exercise release planning,
registry conflicts, retries, and finalization against local fixtures. Neither
command publishes a package.
