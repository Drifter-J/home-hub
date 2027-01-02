#!/usr/bin/env bash
# The last step, and the only one that can merge. It trusts no earlier job: it reads the pull request, CI's checks
# and the review's status from GitHub again, and does nothing unless all of them hold. Runs no model.
# Needs PR and SHA, the commit the earlier jobs looked at, and DISPATCH_TOKEN (this run's, to start the next one).
. "$(dirname "$0")/lib.sh"
number "$PR"
need_bot
: "${DISPATCH_TOKEN:?}"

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
if unheard "$issue" "$PR"; then
  GH_TOKEN=$DISPATCH_TOKEN gh workflow run factory-pr.yml --repo "$REPO" -f issue="$issue"
  leave "a person has commented since the builder last looked, so the builder is asked to answer that."
fi

if [ "$(jq -r .draft <<<"$pr_json")" = true ]; then
  gh pr ready "$PR" --repo "$REPO"
fi

# With `hold`, a person with write access decides. Asking for the owner's review is what tells them.
if has "$names" hold; then
  verdict=$(people_say "$PR" "$sha")
  if [ "$verdict" = none ] && ! jq -e --arg owner "$OWNER" '[.requested_reviewers[].login] | index($owner)' <<<"$pr_json" >/dev/null; then
    gh api --method POST "repos/$REPO/pulls/$PR/requested_reviewers" -f "reviewers[]=$OWNER" --silent
  fi
  if [ "$verdict" != approved ]; then
    not_working "$issue"
    leave "its issue has the hold label, so it waits for a person to approve ${sha:0:7}."
  fi
fi

# The builder has answered them, but whether that is what they meant is theirs to say. Their approval starts this again.
# The hourly sweep does when they only resolve a conversation.
asking=$(still_asking "$PR")
if [ -n "$asking" ]; then
  while read -r who; do
    if ! jq -e --arg who "$who" '[.requested_reviewers[].login] | index($who)' <<<"$pr_json" >/dev/null; then
      gh api --method POST "repos/$REPO/pulls/$PR/requested_reviewers" -f "reviewers[]=$who" --silent
    fi
  done <<<"$asking"
  not_working "$issue"
  leave "a person's review still asks for changes or has an open conversation, so they are asked to look again."
fi

# The commit on main is named after the pull request, as when a person squashes one. `sha` makes GitHub refuse if
# the branch has moved since the checks above. It also refuses when another merge lands at the same moment, so this
# has three tries.
for try in 1 2 3; do
  if refusal=$(gh api --method PUT "repos/$REPO/pulls/$PR/merge" -f merge_method=squash -f sha="$sha" \
    -f commit_title="$title (#$PR)" --jq .message 2>&1); then
    not_working "$issue"
    say "Merged #$PR. CI publishes it from main, and the issue closes once it is live."
    exit 0
  fi
  # Another pull request got to the same lines first. The next run sees that too, and gives it to the builder.
  if clashes "$PR"; then
    GH_TOKEN=$DISPATCH_TOKEN gh workflow run factory-pr.yml --repo "$REPO" -f issue="$issue"
    leave "it clashes with main, so the builder is asked to put that right."
  fi
  [ "$try" = 3 ] || sleep "${PAUSE:-5}"
done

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
