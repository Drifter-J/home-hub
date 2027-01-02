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

# Its work is merged and CI hasn't published it yet. `live.sh` closes it then, so there is nothing to build.
merged=$(waiting_to_publish "$ISSUE")
if [ -n "$merged" ]; then
  say "Nothing to do: #$ISSUE is merged, and closes once it is published."
  exit 0
fi

working "$ISSUE"
out go triage
