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

for issue in $issues; do
  branch="factory/issue-$issue"
  if grep -qE "(^| )$branch$" <<<"$active"; then
    say "#$issue: something is running."
    continue
  fi
  pr_json=$(pull_request "$branch")
  if [ -z "$pr_json" ]; then
    merged=$(waiting_to_publish "$issue")
    if [ -n "$merged" ]; then
      say "#$issue: merged, and closes once it is published."
      continue
    fi
    # Its gate would refuse this one every hour.
    if ! let_in "$issue"; then
      say "#$issue: nobody with write access put \`factory\` on it."
      continue
    fi
    gh workflow run factory-start.yml --repo "$REPO" -f issue="$issue"
    say "#$issue: asked to start."
    continue
  fi
  # Leave what has only just changed to the event that is on its way.
  if jq -e '(.updated_at | fromdate) > (now - 900)' <<<"$pr_json" >/dev/null; then
    say "#$issue: changed in the last 15 minutes."
    continue
  fi
  # A ready pull request whose issue has `hold` waits for a person. Any other is looked at again.
  if jq -e '.draft' <<<"$pr_json" >/dev/null || ! has "$(labels "$issue")" hold; then
    gh workflow run factory-pr.yml --repo "$REPO" -f issue="$issue"
    say "#$issue: asked to look at #$(jq -r .number <<<"$pr_json") again."
  fi
done
