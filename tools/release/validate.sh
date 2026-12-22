#!/usr/bin/env bash
# Copyright 2026-present cueaz
# SPDX-License-Identifier: MIT
set -euo pipefail

# Only the dedicated synchronization job may supply a generated patch.
# Inspect the index before reading any files from it.
while IFS= read -r -d '' path; do
  case "$path" in
    package.json|pnpm-lock.yaml|pnpm-workspace.yaml|packages/node/versions.json) ;;
    apps/cli/package.json|packages/node/package.json|packages/web/package.json|packages/workerd/package.json) ;;
    apps/cli/dist/*.json|packages/node/dist/*|packages/node/lines/*|packages/web/dist/*|packages/workerd/dist/*) ;;
    *) echo "Unexpected synchronization path $path" >&2; exit 1 ;;
  esac
done < <(git diff --cached --name-only --no-renames -z)
git diff --cached --raw --no-renames | awk '$2 != "100644" && $2 != "000000" {exit 1}'
for file in apps/cli/package.json packages/{node,web,workerd}/package.json; do
  diff -u <(git show "HEAD:$file" | jq -S 'del(.version)') <(jq -S 'del(.version)' "$file")
  jq -e '.version | test("^[0-9]+[.][0-9]+[.][0-9]+$")' "$file"
done
normalize_root() {
  jq -S '.devDependencies |= with_entries(select((.key|test("^node[0-9]+$")) and .value=="catalog:" | not))'
}
diff -u <(git show HEAD:package.json | normalize_root) <(normalize_root <package.json)
normalize_workspace() {
  grep -Ev "^  ('?(@types/node|@cloudflare/workers-types|@webref/[a-z]+|@mdn/browser-compat-data|workerd|kdljs|webidl2|bcd-idl-mapper|jsonc-parser)'?: |node[0-9]+: npm:@types/node@)[0-9]+[.][0-9]+[.][0-9]+$|^  '@typescript/dom-lib-generator': https://codeload[.]github[.]com/microsoft/TypeScript-DOM-lib-generator/tar[.]gz/[a-f0-9]{40}$"
}
diff -u <(git show HEAD:pnpm-workspace.yaml | normalize_workspace) <(normalize_workspace <pnpm-workspace.yaml)
