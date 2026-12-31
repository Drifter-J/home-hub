#!/usr/bin/env bash
# Posts the reviewer's verdict as a comment and as the `Factory review` status. The reviewer itself holds no token
# that can write, so this plain script does it. Runs no model.
# Needs ISSUE, PR, SHA (the commit that was reviewed), VERDICT (the model's JSON) and COST.
. "$(dirname "$0")/lib.sh"
number "$ISSUE"
number "$PR"
[[ $SHA =~ ^[0-9a-f]{40}$ ]] || die "Not a commit."
out next none

if ! jq -e '(.pass | type) == "boolean"' <<<"${VERDICT:-}" >/dev/null 2>&1; then
  stop "$ISSUE" "$PR" "The review gave no verdict."
  exit 1
fi

if [ "$(jq -r .pass <<<"$VERDICT")" = true ]; then
  state=success
  title='passed'
else
  state=failure
  title='changes needed'
fi

jq -r --arg title "$title" --arg sha "${SHA:0:7}" --arg cost "${COST:-}" --arg run "$RUN_URL" '
  "<!-- factory:review -->\n## Factory review: \($title)\n\nOf \($sha), by a reviewer that saw the issue and the change, and none of the builder\u0027s reasoning.\n\n\(.summary // "")\n",
  (if (.findings // []) | length > 0 then "### To put right\n", ((.findings // [])[] | "- `\(.file // "?")`\(if .line then ", line \(.line)" else "" end): \(.problem // "")\(if (.rule // "") != "" then " (\(.rule))" else "" end)"), "" else empty end),
  (if (.notes // []) | length > 0 then "### Smaller things, not in the way\n", ((.notes // [])[] | "- \(.)"), "" else empty end),
  "[The run](\($run))\(if $cost != "" then ". Review: \($cost)." else "" end)"' <<<"$VERDICT" | comment "$PR"

# A push since the review started makes it a verdict on an older commit. The status still goes on the commit it read.
gh api --method POST "repos/$REPO/statuses/$SHA" -f state="$state" -f context='Factory review' \
  -f description="Independent review: $title" -f target_url="$RUN_URL" --silent

head=$(gh api "repos/$REPO/pulls/$PR" --jq .head.sha)
if [ "$head" != "$SHA" ]; then
  say "The pull request has moved on from ${SHA:0:7}, so nothing follows from this review."
  exit 0
fi

if [ "$state" = success ]; then
  out next merge
elif start_round "$ISSUE" "$PR" "the review asked for changes"; then
  out next fix
fi
