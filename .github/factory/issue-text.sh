#!/usr/bin/env bash
# Writes what the owner and the people the owner gave access to wrote about an issue to a file for a model to
# read. Nobody else's words go in: the repository is public, so anyone can open an issue or comment on one.
# GitHub says who is who: `author_association` is OWNER or COLLABORATOR only for those two.
# The only other issues whose text goes in are the factory's own: for CI on main, or for a repair the reviewer wants on its own.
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

# What they wrote in GitHub's reviews of the pull request, which it keeps apart from the comments: each review's own
# words, then its comments on lines, with the end of the code each one is about. A dismissed review no longer counts.
reviews() {
  local given lines
  given=$(gh api --paginate "repos/$REPO/pulls/$1/reviews?per_page=100" | jq -s 'add // []')
  lines=$(gh api --paginate "repos/$REPO/pulls/$1/comments?per_page=100" | jq -s 'add // []')
  jq -rn --arg owner "$OWNER" --slurpfile given <(echo "$given") --slurpfile lines <(echo "$lines") '
    def theirs: .user.login == $owner or .author_association == "COLLABORATOR";
    $given[0][] | select(theirs and .state != "DISMISSED") | . as $review
    | [$lines[0][] | select(theirs and .pull_request_review_id == $review.id)] as $on_lines
    | select((.body // "") != "" or ($on_lines | length) > 0)
    | "### Review of \(.submitted_at), of commit \((.commit_id // "")[0:7]): \(
        {APPROVED: "approved", CHANGES_REQUESTED: "asked for changes"}[.state] // "commented")\n\n\(.body // "")\n",
      ($on_lines[] | "#### On `\(.path)`\(if (.line // .original_line) then ", line \(.line // .original_line)" else "" end)\n\n\(
        (.diff_hunk // "") | split("\n") | .[-4:] | map("> " + .) | join("\n"))\n\n\(.body // "")\n")'
}

{
  echo "# Issue $issue, in the owner's words"
  echo
  gh api "repos/$REPO/issues/$issue" | jq -r --arg owner "$OWNER" --arg bot "$BOT" '
    if .user.login == $owner or .author_association == "COLLABORATOR" then
      "## Title\n\n\(.title)\n\n## Text\n\n\(if (.body // "") == "" then "None: the title is the whole request." else .body end)\n"
    elif (.pull_request | not) and .user.login == $bot and ((.body // "") | startswith("<!-- factory:main ")) then
      "The factory opened this issue itself, for what CI found on main. `main-failed.sh` wrote it, with the end of each job\u0027s log.\n\n## Title\n\n\(.title)\n\n## Text\n\n\(.body)\n"
    elif (.pull_request | not) and .user.login == $bot and ((.body // "") | startswith("<!-- factory:elsewhere ")) then
      "The factory opened this issue itself, for a repair its reviewer wants in a pull request of its own. The reviewer wrote it.\n\n## Title\n\n\(.title)\n\n## Text\n\n\(.body)\n"
    else "Somebody without access to the repository opened this issue, so its title and text are left out. Only the comments below count.\n" end'
  echo "## Their comments on the issue"
  echo
  owners "$issue"
  if [ -n "$pr" ]; then
    number "$pr"
    echo "## Their comments on the pull request"
    echo
    owners "$pr"
    echo "## Their reviews of the pull request"
    echo
    reviews "$pr"
  fi
} >"$file"
