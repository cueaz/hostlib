#!/usr/bin/env bash
# Copyright 2026-present cueaz
# SPDX-License-Identifier: MIT
# Exercise the workflow's shell with local fixtures only. No remote credentials.
set -euo pipefail

sandbox=$(mktemp -d)
trap 'rm -rf "$sandbox"' EXIT
cp "$1"/*.tgz "$sandbox/"
for job in prepare publish finalize; do
  awk -v job="$job:" '
    /^  [a-z]+:$/ { selected = $1 == job }
    selected && /^        run: \|$/ { body = 1; next }
    body && /^          / { print substr($0, 11); next }
    body { exit }
  ' .github/workflows/release.yaml > "$sandbox/$job.sh"
  test -s "$sandbox/$job.sh"
  bash -n "$sandbox/$job.sh"
done
cd "$sandbox"
GITHUB_REPOSITORY=$(tar -xOf cli.tgz package/package.json | jq -r '.repository.url | ltrimstr("git+https://github.com/") | rtrimstr(".git")')
export GITHUB_REPOSITORY GITHUB_RUN_ID=1 GITHUB_RUN_ATTEMPT=1
export SHA=1234567890123456789012345678901234567890
export GITHUB_EVENT_NAME=push GITHUB_SHA=$SHA GITHUB_OUTPUT=outputs
export CLI=1 NODE=2 WEB=3 WORKERD=4 RESUME=
export PATHS='["packages/cli","packages/node","packages/web","packages/workerd"]'

# Shadow all external writers, including on machines with authenticated tools.
gh() {
  case "$*" in
    *PATCH*) echo '{"draft":false}' ;;
    *releases/*)
      local key
      case "$2" in
        */1) key=cli ;;
        */2) key=node ;;
        */3) key=web ;;
        */4) key=workerd ;;
        *) exit 1 ;;
      esac
      tar -xOf "$key.tgz" package/package.json |
        jq '{draft:true, prerelease:false, target_commitish:env.SHA,
          tag_name:((.name|split("/")|last)+"-v"+.version)}' ;;
    *git/ref/tags/*) jq -n '{object:{type:"commit",sha:env.SHA}}' ;;
    *compare/*) jq -n '{merge_base_commit:{sha:env.SHA}}' ;;
    *) exit 1 ;;
  esac
}
pnpm() {
  [[ "$1" == publish && "$2" == "$KEY.tgz" && "$MODE" == publish ]]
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

bash prepare.sh
plan=$(sed -n 's/^plan=//p' outputs)
jq -e 'length == 4' <<< "$plan"
for key in cli node web workerd; do
  export KEY="$key"
  item=$(jq -ce '.[] | select(.key == env.KEY)' <<< "$plan")
  NAME=$(jq -r .name <<< "$item")
  VERSION=$(jq -r .version <<< "$item")
  TAG=$(jq -r .tag <<< "$item")
  ID=$(jq -r .id <<< "$item")
  export NAME VERSION TAG ID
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
  [[ "$(grep -cx "$key" published)" == 1 ]]
  bash finalize.sh
done
CLI= NODE= WEB= WORKERD= RESUME=4 GITHUB_EVENT_NAME=workflow_dispatch bash prepare.sh
tail -1 outputs | sed 's/^plan=//' | jq -e 'length == 1 and .[0].key == "workerd"'
