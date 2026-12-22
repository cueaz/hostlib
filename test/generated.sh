#!/usr/bin/env bash
# Copyright 2026-present cueaz
# SPDX-License-Identifier: MIT
set -euo pipefail

script="$PWD/tools/generated.sh"
sandbox=$(mktemp -d)
trap 'rm -rf "$sandbox"' EXIT
cd "$sandbox"
git init -q
git config user.name test
git config user.email test@example.invalid
git config commit.gpgSign false
git config core.hooksPath /dev/null
for host in web node workerd; do
  mkdir -p "packages/$host/dist"
  echo baseline > "packages/$host/dist/index"
done
mkdir -p apps/cli/dist packages/node/lines
echo baseline >packages/node/lines/index
echo baseline > apps/cli/dist/index
git add packages apps
git commit -qm initial
bash "$script" check

expect_drift() {
  if bash "$script" check 2>errors || ! grep -q "$1" errors; then
    echo "Missing drift diagnostic for $1" >&2
    exit 1
  fi
}
echo update > apps/cli/dist/index
expect_drift apps/cli/dist/index
echo update > packages/node/dist/index
expect_drift packages/node/dist/index
echo new > packages/web/dist/new
expect_drift packages/web/dist/new
git rm -q packages/workerd/dist/index
mkdir -p packages/workerd/dist
echo replacement > packages/workerd/dist/replacement
expect_drift packages/workerd/dist/index
echo unrelated > package.json
git add package.json
bash "$script" commit
bash "$script" check
[[ "$(git diff --cached --name-only)" == package.json ]]
[[ "$(git rev-list --count HEAD)" == 2 ]]
bash "$script" commit
[[ "$(git rev-list --count HEAD)" == 2 ]]
