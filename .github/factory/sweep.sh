#!/usr/bin/env bash
# Every hour: finds factory issues that nothing is working on, and starts the right workflow for each again. The
# workflow it starts decides what to do, or tells the owner it is stuck. Runs no model, and changes nothing itself.
. "$(dirname "$0")/lib.sh"

issues=$(gh api --paginate "repos/$REPO/issues?state=open&labels=factory&sort=created&direction=asc&per_page=100" |
  jq -rs '.[][] | select(.pull_request | not) | select([.labels[].name] | index("needs-human") | not) | .number')
if [ -z "$issues" ]; then
  say "No factory issue is waiting."
  exit 0
fi
need_bot

# What is running or about to: the factory's own runs are named after their branch, and CI's are on it.
active=$(for status in requested queued pending waiting in_progress; do
  gh api "repos/$REPO/actions/runs?status=$status&per_page=100" |
    jq -r --arg repo "$REPO" '.workflow_runs[] | select(.head_repository.full_name == $repo) | .display_title, .head_branch'
done)

started=no
for issue in $issues; do
  branch="factory/issue-$issue"
  if grep -qE "(^| )$branch$" <<<"$active"; then
    say "#$issue: something is running."
    continue
  fi
  pr_json=$(pull_request "$branch")
  if [ -z "$pr_json" ]; then
    # One start an hour, oldest first. Its gate still says no while another is being built or the day is full.
    if [ "$started" = no ]; then
      # Its gate would refuse this one every hour, and the ones behind it would never start.
      if ! let_in_by_owner "$issue"; then
        say "#$issue: the owner didn't put \`factory\` on it."
        continue
      fi
      gh workflow run factory-start.yml --repo "$REPO" -f issue="$issue"
      started=yes
      say "#$issue: asked to start."
    fi
    continue
  fi
  # Leave what has only just changed to the event that is on its way.
  if jq -e '(.updated_at | fromdate) > (now - 900)' <<<"$pr_json" >/dev/null; then
    say "#$issue: changed in the last 15 minutes."
    continue
  fi
  # A pull request that is ready waits for the owner. Only one that may merge itself is looked at again.
  if jq -e '.draft' <<<"$pr_json" >/dev/null || has "$(labels "$issue")" auto; then
    gh workflow run factory-pr.yml --repo "$REPO" -f issue="$issue"
    say "#$issue: asked to look at #$(jq -r .number <<<"$pr_json") again."
  fi
done
