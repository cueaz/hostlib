#!/usr/bin/env bash
# Copyright 2026-present cueaz
# SPDX-License-Identifier: MIT
set -euo pipefail

script="$PWD/tools/release/validate.sh"
license_check="$PWD/tools/release/workerd-license.sh"
sandbox=$(mktemp -d)
trap 'rm -rf "$sandbox"' EXIT
for file in package.json pnpm-workspace.yaml apps/cli/package.json packages/{node,web,workerd}/package.json; do
  mkdir -p "$sandbox/$(dirname "$file")"
  cp "$file" "$sandbox/$file"
done
cd "$sandbox"
git init -q
git config user.name test
git config user.email test@example.invalid
git config commit.gpgSign false
git config core.hooksPath /dev/null
git add .
git commit -qm baseline
mkdir -p packages/node/lines/26/dist
echo generated >packages/node/lines/26/dist/globals.d.ts
jq '.devDependencies.node26="catalog:"' package.json >next
mv next package.json
jq '.version="28.0.0"' packages/node/package.json >next
mv next packages/node/package.json
sed "s/@types\/node': [0-9.]*/@types\/node': 28.0.0/" pnpm-workspace.yaml >next
mv next pnpm-workspace.yaml
git add .
bash "$script"
echo unexpected >tools.ts
git add tools.ts
if bash "$script" >/dev/null 2>&1; then exit 1; fi
git restore --staged tools.ts
jq '.scripts.preinstall="unexpected"' package.json >next
mv next package.json
git add package.json
if bash "$script" >/dev/null 2>&1; then exit 1; fi

# Exercise the release check against a local tag without contacting GitHub.
git config tag.gpgSign false
git config uploadpack.allowFilter true
mkdir -p third_party/workerd node_modules/workerd
echo original >LICENSE
cp LICENSE third_party/workerd/LICENSE
git add LICENSE
git commit -qm license -- LICENSE
git tag v1.20261217.1
echo notice >NOTICE
git add NOTICE
git commit -qm notice -- NOTICE
git tag v1.20261217.2
export GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0="url.file://$PWD.insteadOf"
export GIT_CONFIG_VALUE_0=https://github.com/cloudflare/workerd.git
echo '{"version":"1.20261217.1"}' >node_modules/workerd/package.json
bash "$license_check"
echo altered >>third_party/workerd/LICENSE
if bash "$license_check" >/dev/null 2>&1; then exit 1; fi
cp LICENSE third_party/workerd/LICENSE
echo '{"version":"1.20261217.2"}' >node_modules/workerd/package.json
if bash "$license_check" >/dev/null 2>&1; then exit 1; fi
