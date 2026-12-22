#!/usr/bin/env bash
# Copyright 2026-present cueaz
# SPDX-License-Identifier: MIT
set -euo pipefail

paths=(packages/{web,node,workerd}/dist apps/cli/dist packages/node/lines)
case "${1:-check}" in
  check)
    changes=$(git status --porcelain=v1 --untracked-files=all -- "${paths[@]}")
    if [[ -n "$changes" ]]; then
      printf '%s\n' "$changes" 'Generated files differ. Run pnpm build and commit the results.' >&2
      exit 1
    fi
    ;;
  commit)
    git add -A -- "${paths[@]}"
    if ! git diff --cached --quiet -- "${paths[@]}"; then
      git commit --only -m 'fix: refresh generated host declarations' -- "${paths[@]}"
    fi
    ;;
  *) exit 2 ;;
esac
