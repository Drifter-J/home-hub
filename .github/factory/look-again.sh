#!/usr/bin/env bash
# Run when a person comments: starts `factory-pr.yml` for the factory pull request the comment is about. Runs no model.
# Needs NUMBER, the issue or pull request that has the comment.
. "$(dirname "$0")/lib.sh"
number "$NUMBER"
issue=$NUMBER
if [ "$(gh api "repos/$REPO/issues/$NUMBER" --jq 'has("pull_request")')" = true ]; then
  branch=$(gh api "repos/$REPO/pulls/$NUMBER" --jq .head.ref)
  [[ $branch =~ ^factory/issue-([1-9][0-9]*)$ ]] || die "Not a factory branch."
  issue=${BASH_REMATCH[1]}
fi
# With no pull request yet, the comment is seen once there is one and CI has looked at it.
if [ -z "$(pull_request "factory/issue-$issue")" ]; then
  say "#$issue has no open pull request from the factory yet."
  exit 0
fi
gh workflow run factory-pr.yml --repo "$REPO" -f issue="$issue"
say "#$issue: asked to look again."
