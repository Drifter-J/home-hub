#!/usr/bin/env bash
# Writes what the owner and the people the owner gave access to wrote about an issue to a file for a model to
# read. Nobody else's words go in: the repository is public, so anyone can open an issue or comment on one.
# GitHub says who is who: `author_association` is OWNER or COLLABORATOR only for those two.
# The one other issue whose text goes in is the factory's own, for a CI run that failed on main.
# Usage: bash issue-text.sh <issue> <file to write> [pull request]
. "$(dirname "$0")/lib.sh"
issue=$1
file=$2
pr=${3:-}
number "$issue"

owners() {
  gh api --paginate "repos/$REPO/issues/$1/comments?per_page=100" |
    jq -rs --arg owner "$OWNER" '.[][] | select(.user.login == $owner or .author_association == "COLLABORATOR") |
      "### Comment of \(.created_at)\n\n\(.body // "")\n"'
}

{
  echo "# Issue $issue, in the owner's words"
  echo
  gh api "repos/$REPO/issues/$issue" | jq -r --arg owner "$OWNER" --arg bot "$BOT" '
    if .user.login == $owner or .author_association == "COLLABORATOR" then
      "## Title\n\n\(.title)\n\n## Text\n\n\(if (.body // "") == "" then "None: the title is the whole request." else .body end)\n"
    elif (.pull_request | not) and .user.login == $bot and ((.body // "") | startswith("<!-- factory:main ")) then
      "The factory opened this issue itself, for a CI run that failed on main. `main-failed.sh` wrote it, with the end of each failed job\u0027s log.\n\n## Title\n\n\(.title)\n\n## Text\n\n\(.body)\n"
    else "Somebody without access to the repository opened this issue, so its title and text are left out. Only the comments below count.\n" end'
  echo "## Their comments on the issue"
  echo
  owners "$issue"
  if [ -n "$pr" ]; then
    number "$pr"
    echo "## Their comments on the pull request"
    echo
    owners "$pr"
  fi
} >"$file"
