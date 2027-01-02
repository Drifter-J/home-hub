#!/usr/bin/env bash
# When the reviewer found a repair that belongs in a pull request of its own: opens an issue for it and starts the
# factory on it. Otherwise the repair is taken out of the change it came with and lost. Runs no model.
# Needs ISSUE, PR, SHA (the commit that was reviewed), VERDICT (the model's JSON), GH_TOKEN (the factory's) and
# DISPATCH_TOKEN (this run's, to start the other workflow).
. "$(dirname "$0")/lib.sh"
: "${DISPATCH_TOKEN:?}"
number "$ISSUE"
number "$PR"
[[ $SHA =~ ^[0-9a-f]{40}$ ]] || die "Not a commit."
need_bot

if ! jq -e '(.elsewhere.title // "") != "" and (.elsewhere.text // "") != ""' <<<"${VERDICT:-}" >/dev/null 2>&1; then
  say "The review found nothing that belongs in a pull request of its own."
  exit 0
fi
# Two limits, so that issues can't breed: none from an issue the factory opened itself, and one for each pull request.
if own_issue "$ISSUE"; then
  say "The review wants a repair made on its own, but the factory opened #$ISSUE itself, so that is left to a person."
  exit 0
fi
marker="<!-- factory:elsewhere $PR -->"
had=$(gh api --paginate "repos/$REPO/issues?state=all&labels=factory&per_page=100" | jq -rs --arg bot "$BOT" --arg marker "$marker" '
  [.[][] | select((.pull_request | not) and .user.login == $bot and ((.body // "") | startswith($marker))) | .number][0] // empty')
if [ -n "$had" ]; then
  say "#$had was already opened for a repair from #$PR."
  exit 0
fi

title=$(jq -r '.elsewhere.title | gsub("\\s+"; " ") | .[0:120]' <<<"$VERDICT")
body=$(mktemp)
{
  # `lib.sh` and `issue-text.sh` know the factory's own issue by this line.
  echo "$marker"
  echo "The factory's reviewer found this repair in #$PR, at $SHA. It has nothing to do with that change, so it needs a pull request of its own."
  echo
  jq -r '.elsewhere.text | .[0:20000]' <<<"$VERDICT" | without_closing
  echo
  echo 'The factory opened this itself, and no person wrote it. Check the cause before putting it right, and never skip, loosen or delete a check to get it through.'
} >"$body"
new=$(gh api --method POST "repos/$REPO/issues" -f title="$title" -F body=@"$body" -f 'labels[]=factory' --jq .number)
number "$new"
# As in `main-failed.sh`: GitHub starts nothing for the factory's own label, and the hourly sweep asks again if this is lost.
GH_TOKEN=$DISPATCH_TOKEN gh workflow run factory-start.yml --repo "$REPO" -f issue="$new"
say "Opened #$new for a repair from #$PR, and asked the factory to start on it."
