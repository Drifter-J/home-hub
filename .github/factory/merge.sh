#!/usr/bin/env bash
# The last step, and the only one that can merge. It trusts no earlier job: it reads the pull request, CI's checks
# and the review's status from GitHub again, and does nothing unless all of them hold. Runs no model.
# Needs PR and SHA, the commit the earlier jobs looked at.
. "$(dirname "$0")/lib.sh"
number "$PR"
need_bot

pr_json=$(gh api "repos/$REPO/pulls/$PR")
branch=$(jq -r .head.ref <<<"$pr_json")
sha=$(jq -r .head.sha <<<"$pr_json")
title=$(jq -r .title <<<"$pr_json")
if ! jq -e --arg bot "$BOT" --arg repo "$REPO" \
  '.state == "open" and .user.login == $bot and .head.repo.full_name == $repo and .base.ref == "main"' <<<"$pr_json" >/dev/null ||
  ! [[ $branch =~ ^factory/issue-([1-9][0-9]*)$ ]]; then
  die "#$PR isn't an open pull request from the factory."
fi
issue=${BASH_REMATCH[1]}

leave() {
  say "#$PR is left as it is: $1"
  exit 0
}
[ "$sha" = "$SHA" ] || leave "it has moved on from ${SHA:0:7}."
names=$(labels "$issue")
has "$names" factory || leave "its issue no longer has the factory label."
has "$names" needs-human && leave "it is waiting for the owner."
[ "$(checks_state "$sha")" = pass ] || leave "CI hasn't passed on ${sha:0:7}."
[ "$(review_state "$sha")" = success ] || leave "the review hasn't passed on ${sha:0:7}."

pictures=$(gh api --paginate "repos/$REPO/pulls/$PR/files?per_page=100" | jq -s \
  '[.[][] | select([.filename, .previous_filename // ""] | any(startswith("tests/looks/pictures/")))] | length')

# Without `auto`, or with new pictures, the owner decides. Asking for their review is what tells them.
if ! has "$names" auto || [ "$pictures" -gt 0 ]; then
  if [ "$(jq -r .draft <<<"$pr_json")" = true ]; then
    gh pr ready "$PR" --repo "$REPO"
  fi
  verdict=$(gh api --paginate "repos/$REPO/pulls/$PR/reviews?per_page=100" | jq -rs --arg owner "$OWNER" --arg sha "$sha" '
    [.[][] | select(.user.login == $owner and (.state == "APPROVED" or .state == "CHANGES_REQUESTED" or .state == "DISMISSED"))] | last
    | if . == null or .commit_id != $sha then "none" elif .state == "APPROVED" then "approved" else "other" end')
  if [ "$verdict" = none ] && ! jq -e --arg owner "$OWNER" '[.requested_reviewers[].login] | index($owner)' <<<"$pr_json" >/dev/null; then
    gh api --method POST "repos/$REPO/pulls/$PR/requested_reviewers" -f "reviewers[]=$OWNER" --silent
  fi
  has "$names" auto || leave "CI and the review have passed, and the owner merges it."
  [ "$verdict" = approved ] || leave "it changes pictures, so it waits for the owner to approve ${sha:0:7}."
fi

if [ "$(jq -r .draft <<<"$pr_json")" = true ] && [ "$pictures" -eq 0 ]; then
  gh pr ready "$PR" --repo "$REPO"
fi

# The commit on main is named after the pull request, as when a person squashes one. `sha` makes GitHub refuse if
# the branch has moved since the checks above.
if refusal=$(gh api --method PUT "repos/$REPO/pulls/$PR/merge" -f merge_method=squash -f sha="$sha" \
  -f commit_title="$title (#$PR)" --jq .message 2>&1); then
  say "Merged #$PR. CI publishes it from main."
  exit 0
fi

# Main has moved on and GitHub wants the branch level with it. Bringing it level starts CI and the review again.
behind=$(gh api "repos/$REPO/compare/main...$sha" --jq .behind_by)
if [ "$behind" -gt 0 ] && [ "$(rounds "$issue" "$PR" update)" -lt "$MAX_UPDATES" ]; then
  if gh api --method PUT "repos/$REPO/pulls/$PR/update-branch" -f expected_head_sha="$sha" --silent; then
    printf '%s\n' '<!-- factory:update -->' "GitHub wouldn't merge this while it was behind main, so main has been merged into it. CI and the review look at it again." | comment "$PR"
    exit 0
  fi
fi
stop "$issue" "$PR" "$(printf '%s\n' "CI and the review passed, but GitHub wouldn't merge it:" '' "$(head -c 1000 <<<"$refusal")")"
exit 1
