#!/usr/bin/env bash
# Writes what the owner wrote about an issue to a file for a model to read. Nobody else's words go in: the
# repository is public, so anyone can open an issue or comment on one.
# Usage: bash issue-text.sh <issue> <file to write> [pull request]
. "$(dirname "$0")/lib.sh"
issue=$1
file=$2
pr=${3:-}
number "$issue"

owners() {
  gh api --paginate "repos/$REPO/issues/$1/comments?per_page=100" |
    jq -rs --arg owner "$OWNER" '.[][] | select(.user.login == $owner) | "### Comment of \(.created_at)\n\n\(.body // "")\n"'
}

{
  echo "# Issue $issue, in the owner's words"
  echo
  gh api "repos/$REPO/issues/$issue" | jq -r --arg owner "$OWNER" '
    if .user.login == $owner then "## Title\n\n\(.title)\n\n## Text\n\n\(.body // "")\n"
    else "Somebody else opened this issue, so its title and text are left out. Only the comments below count.\n" end'
  echo "## The owner's comments on the issue"
  echo
  owners "$issue"
  if [ -n "$pr" ]; then
    number "$pr"
    echo "## The owner's comments on the pull request"
    echo
    owners "$pr"
  fi
} >"$file"
