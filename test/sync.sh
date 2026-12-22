#!/usr/bin/env bash
# Copyright 2026-present cueaz
# SPDX-License-Identifier: MIT
set -euo pipefail

script="$PWD/tools/release/validate.sh"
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
