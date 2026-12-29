#!/bin/sh
# Copies the git hooks into place. Runs by itself after `npm install`.
# A copy, not core.hooksPath: it then covers every worktree and every branch,
# including older branches that don't have these files.
set -e
cd "$(dirname "$0")/.."
git rev-parse --git-dir >/dev/null 2>&1 || exit 0
target=$(git rev-parse --git-path hooks/pre-push)
mkdir -p "$(dirname "$target")"
cp scripts/git-hooks/pre-push "$target"
chmod +x "$target"
