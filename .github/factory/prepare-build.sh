#!/usr/bin/env bash
# Gets the builder's desk ready: the owner's words, the earlier work and what was wrong with it, and the prompt.
# Run from a copy of main's `.github/factory`, with the project checked out at main. Holds a token that can only read.
# Needs ISSUE and MODE (`build` or `fix`).
. "$(dirname "$0")/lib.sh"
tools=$(dirname "$0")
number "$ISSUE"
desk="$RUNNER_TEMP/factory"
mkdir -p "$desk/out"
branch="factory/issue-$ISSUE"

# The commit is made later by a plain step, as the factory.
be_the_bot
git config user.name "$GIT_AUTHOR_NAME"
git config user.email "$GIT_AUTHOR_EMAIL"

pr=
if [ "$MODE" = fix ]; then
  pr_json=$(pull_request "$branch")
  [ -n "$pr_json" ] || die "There is no open pull request to put right."
  pr=$(jq -r .number <<<"$pr_json")
  sha=$(jq -r .head.sha <<<"$pr_json")
  git fetch --quiet --no-tags origin "$sha"
  git checkout --quiet --detach "$sha"

  {
    echo "# What to put right on ${sha:0:7}"
    echo
    if [ "$(review_state "$sha")" = failure ]; then
      echo '## The review'
      echo
      gh api --paginate "repos/$REPO/issues/$pr/comments?per_page=100" | jq -rs --arg bot "$BOT" \
        '[.[][] | select(.user.login == $bot and (.body | startswith("<!-- factory:review -->")))] | last | .body // "The review failed, but its comment is missing."'
      echo
    fi
    # The end of each failed job's log. A job's number is its check's number.
    gh api --paginate "repos/$REPO/commits/$sha/check-runs?per_page=100" | jq -rs --argjson names "$CHECKS" '
      [.[].check_runs[] | select(.app.slug == "github-actions" and (.name as $name | $names | index($name)))]
      | group_by(.name) | map(max_by(.id)) | .[] | select(.status == "completed" and .conclusion != "success") | "\(.id) \(.name)"' |
      while read -r job name; do
        echo "## CI's $name job failed. The end of its log:"
        echo
        echo '```'
        gh api "repos/$REPO/actions/jobs/$job/logs" 2>/dev/null | tail -n 250 | cut -c 1-400 || echo 'The log could not be fetched.'
        echo '```'
        echo
      done
  } >"$desk/findings.md"
fi

bash "$tools/issue-text.sh" "$ISSUE" "$desk/issue.md" "$pr"
triage_said "$ISSUE" >"$desk/triage.md"

{
  cat "$tools/build.md"
  if [ "$MODE" = fix ]; then
    cat "$tools/fix.md"
  fi
  printf '\n## This run\n\n'
  printf -- '- The issue is number %s.\n' "$ISSUE"
  printf -- "- The owner's words are in \`%s\`.\n" "$desk/issue.md"
  printf -- "- Triage's reading of them is in \`%s\`.\n" "$desk/triage.md"
  if [ "$MODE" = fix ]; then
    printf -- "- What to put right is in \`%s\`.\n" "$desk/findings.md"
  fi
  printf -- "- Write your files in \`%s\`.\n" "$desk/out"
} >"$desk/prompt.md"
