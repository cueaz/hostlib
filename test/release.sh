#!/usr/bin/env bash
# Copyright 2026-present cueaz
# SPDX-License-Identifier: MIT
# Exercise the workflow's shell with local fixtures only. No remote credentials.
set -euo pipefail

sandbox=$(mktemp -d)
trap 'rm -rf "$sandbox"' EXIT
cp "$1"/*.tgz "$sandbox/"
awk '
  /^  publish:/ { selected=1 }
  selected && /^        run: \|$/ { body=1; next }
  body && /^          / { print substr($0,11); next }
  body { exit }
' .github/workflows/release.yaml > "$sandbox/publish.sh"
grep -q 'pnpm publish' "$sandbox/publish.sh"
bash -n "$sandbox/publish.sh"
cd "$sandbox"
GITHUB_REPOSITORY=$(tar -xOf web.tgz package/package.json | jq -r '.repository.url | ltrimstr("git+https://github.com/") | rtrimstr(".git")')
export GITHUB_REPOSITORY GITHUB_RUN_ID=1 GITHUB_RUN_ATTEMPT=1
export SHA=1234567890123456789012345678901234567890
gh() { echo "${HEAD_SHA:-$SHA}"; }
pnpm() {
  [[ "$1" == publish && "$2" == "$KEY.tgz" && "$MODE" == publish && "$5" == public && "$6" == --tag && "$7" == "$DIST_TAG" ]]
  echo "$KEY" >> published
}
curl() {
  case "$*" in
    *check=*) printf '%s' "$STATUS" ;;
    *published.tgz*) cp "$KEY.tgz" published.tgz ;;
    *published=*) : ;;
    *) exit 1 ;;
  esac
}
export -f gh pnpm curl

for archive in *.tgz; do
  export KEY="${archive%.tgz}"
  NAME=$(tar -xOf "$archive" package/package.json | jq -r .name)
  VERSION=$(tar -xOf "$archive" package/package.json | jq -r .version)
  DIST_TAG=latest
  if [[ "$KEY" =~ ^node[0-9]+$ ]]; then DIST_TAG="node-${VERSION%%.*}"; fi
  export NAME VERSION DIST_TAG
  if HEAD_SHA=other MODE=publish STATUS=404 bash publish.sh; then exit 1; fi
  if DIST_TAG=bad MODE=publish STATUS=404 bash publish.sh; then exit 1; fi
  digest="sha512-$(openssl dgst -sha512 -binary "$KEY.tgz" | openssl base64 -A)"
  jq -n --arg integrity "$digest" '{dist:{$integrity}}' >metadata.json
  if MODE=bootstrap STATUS=404 bash publish.sh 2>/dev/null; then exit 1; fi
  if MODE=publish STATUS=500 bash publish.sh; then exit 1; fi
  if VERSION=0.0.0-invalid MODE=publish STATUS=404 bash publish.sh; then exit 1; fi
  MODE=publish STATUS=404 bash publish.sh
  MODE=bootstrap STATUS=200 bash publish.sh
  MODE=publish STATUS=200 bash publish.sh
  echo '{"dist":{"integrity":"wrong"}}' >metadata.json
  if MODE=publish STATUS=200 bash publish.sh; then exit 1; fi
  [[ "$(grep -cx "$KEY" published)" == 1 ]]
done
