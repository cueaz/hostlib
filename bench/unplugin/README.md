# Reproducing the bundler measurements

Use the repository Node and pnpm versions. Put Chrome and Bun 1.5.0 on
PATH or set `CHROME` and `BUN` to their executable paths. Run from the
repository root. The harness writes entry points, graphs and build outputs
in the current directory, so use a fresh temporary directory for each run.

```sh
set -eu
root=$PWD
work=$(mktemp -d)
pnpm install --ignore-scripts --frozen-lockfile --ignore-pnpmfile
pnpm build
HOSTLIB_CANDIDATES="$work/artifacts" pnpm test:pack
pnpm --filter @hostlib/unplugin pack --pack-destination "$work"
cp -R bench/unplugin/app bench/unplugin/*.mts apps/cli/dist/coverage.json "$work/"
cd "$work"
printf '%s\n' '{"name":"hostlib-bench","private":true,"type":"module"}' > package.json
npm install --no-audit --no-fund --ignore-scripts ./hostlib-unplugin-*.tgz \
  ./artifacts/web.tgz vite@8.1.6 rolldown@1.3.4 rollup@4.62.2 \
  esbuild@0.28.1 webpack@5.112.2 @rspack/core@2.3.7
"$root/node_modules/.bin/tsc" -p app
node run.mts
node chrome.mts
node measure.mts
node scale.mts
pwd
```

These consumer dependencies stay outside the workspace and publishing jobs.
Preserve the resulting npm lockfile when comparing two revisions. Transitive
versions can change between fresh installs. Use identical browser and
bundler versions and an idle machine for timing comparisons.

- `web.csv` contains the per-bundle sizes and observed JS requests.
- `application.csv` records Vite builds and Chrome interactions. Delay
  suffixes are milliseconds added by the server to each JS response.
- `scale.csv` records Rollup full and cached builds with 0, 10 and 1,000
  eligible modules.

The app uses the repository's CLI coverage index. To try it manually,
serve either `on/` or `off/` over HTTP. See the [results](../../docs/bundling.md).
