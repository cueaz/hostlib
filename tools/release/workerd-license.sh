#!/usr/bin/env bash
# Copyright 2026-present cueaz
# SPDX-License-Identifier: MIT
set -euo pipefail

# workerd ships no LICENSE in npm. Verify the matching release without
# checking out or executing code from the upstream repository.
version=$(jq -er '.version' node_modules/workerd/package.json)
[[ "$version" =~ ^[0-9]+\.[0-9]{8}\.[0-9]+$ ]]
repo=$(mktemp -d)
trap 'rm -rf "$repo"' EXIT
git init --bare -q "$repo"
git -C "$repo" remote add origin https://github.com/cloudflare/workerd.git
git -C "$repo" fetch --quiet --depth=1 --filter=blob:none origin "refs/tags/v$version"
git -C "$repo" ls-tree --name-only FETCH_HEAD |
  grep -Ei '^(licen[cs]e|notice|copying|copyright|third[-_]?party)' |
  diff -u <(echo LICENSE) -
git -C "$repo" show FETCH_HEAD:LICENSE | cmp third_party/workerd/LICENSE -
