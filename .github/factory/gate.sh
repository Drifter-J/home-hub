#!/usr/bin/env bash
# Decides whether an issue may start now. Runs no model.
# Needs ISSUE, ACTION, EVENT, SENDER (who clicked), GH_TOKEN (the factory's) and DISPATCH_TOKEN (this run's, to start the other workflow).
. "$(dirname "$0")/lib.sh"
: "${ISSUE:?}" "${ACTION?}" "${EVENT:?}" "${SENDER:?}" "${DISPATCH_TOKEN:?}"
number "$ISSUE"
need_bot
out issue "$ISSUE"
out go no

issue=$(gh api "repos/$REPO/issues/$ISSUE")
names=$(jq -c '[.labels[].name]' <<<"$issue")
if [ "$(jq -r 'if .pull_request then "pull request" else .state end' <<<"$issue")" != open ] ||
  ! has "$names" factory || has "$names" needs-human; then
  say "Nothing to do: #$ISSUE isn't an open issue with \`factory\` and without \`needs-human\`."
  exit 0
fi

# The click that started this run must be from someone who may run the factory.
if [ "$EVENT" = issues ] && ! can_run "$SENDER"; then
  say "Nothing to do: $SENDER doesn't have write access."
  exit 0
fi

# So must the one that put the label on, however this run was started.
if ! let_in "$ISSUE"; then
  say "Nothing to do: nobody with write access put \`factory\` on #$ISSUE."
  exit 0
fi

# An issue that already has its pull request carries on from where it was.
branch="factory/issue-$ISSUE"
pr=$(pull_request "$branch" | jq -r '.number // empty')
if [ -n "$pr" ]; then
  working "$ISSUE"
  if [ "$ACTION" = unlabeled ]; then
    printf '%s\n' '<!-- factory:resume -->' "Carrying on. [Follow it]($RUN_URL)" | comment "$pr"
  fi
  GH_TOKEN=$DISPATCH_TOKEN gh workflow run factory-pr.yml --repo "$REPO" -f issue="$ISSUE"
  say "#$ISSUE already has #$pr, so that carries on."
  exit 0
fi

wait_for() {
  say "$1"
  # Said once, and only to a person's own click: the hourly sweep asks again without a word.
  if [ "$EVENT" = issues ]; then
    printf '%s\n' '<!-- factory:queued -->' "$1 The hourly sweep starts this one when there is room." | comment "$ISSUE"
  fi
  exit 0
}

# One issue at a time: a draft pull request is one the factory is still working on.
others=$(gh api --paginate "repos/$REPO/pulls?state=open&per_page=100" | jq -rs --arg bot "$BOT" \
  '.[][] | select(.draft and .user.login == $bot and (.head.ref | test("^factory/issue-[1-9][0-9]*$"))) | .head.ref | ltrimstr("factory/issue-")')
for other in $others; do
  theirs=$(labels "$other")
  if has "$theirs" factory && ! has "$theirs" needs-human; then
    wait_for "Waiting: the factory is still working on #$other."
  fi
done

# At most five builds a day, counted from the comments that start them.
since=$(jq -rn 'now - 86400 | todate')
starts=$(gh api --paginate "repos/$REPO/issues/comments?since=$since&per_page=100" | jq -s --arg bot "$BOT" --arg since "$since" \
  '[.[][] | select(.user.login == $bot and .created_at >= $since and (.body | startswith("<!-- factory:start -->")))] | length')
if [ "$starts" -ge "$MAX_STARTS_A_DAY" ]; then
  wait_for "Waiting: the factory has started $starts builds in the last 24 hours, and $MAX_STARTS_A_DAY is the most."
fi

working "$ISSUE"
out go triage
