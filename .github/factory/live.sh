#!/usr/bin/env bash
# Says on an issue that its change is live, then closes it. Merging closes nothing: CI still has to publish it.
# Works from what GitHub says now, not from the event that started it, so a lost or repeated run does no harm.
# Runs no model. Needs GH_TOKEN, the factory's.
. "$(dirname "$0")/lib.sh"
need_bot

# The open issues, and then only those whose pull request has been merged.
issues=$(gh api --paginate "repos/$REPO/issues?state=open&per_page=100" | jq -rs '.[][] | select(.pull_request | not) | .number')
waiting=
for issue in $issues; do
  if merged=$(waiting_to_publish "$issue") && [ -n "$merged" ]; then
    waiting="$waiting$issue $merged"$'\n'
  fi
done
if [ -z "$waiting" ]; then
  say "No merged issue is waiting to be published."
  exit 0
fi

# The commit that is live: the one CI published last. A run can fail in another job, such as Tutorials, and still have
# published, so it goes by that job. It goes by when the job finished, not the newest run, because an older commit is
# run again to go back to it.
published=
runs=$(gh api "repos/$REPO/actions/workflows/ci.yml/runs?branch=main&event=push&per_page=15" --jq '.workflow_runs[] | "\(.id) \(.head_sha)"')
while read -r id sha; do
  [ -n "$id" ] || continue
  at=$(gh api --paginate "repos/$REPO/actions/runs/$id/jobs?filter=latest&per_page=100" |
    jq -rs '[.[].jobs[] | select(.name == "Publish the app" and .conclusion == "success") | .completed_at] | max // empty')
  [ -z "$at" ] || published="$published$at $sha $id"$'\n'
done <<<"$runs"
read -r _ live run < <(sort -r <<<"$published" | head -n 1) || true

# close_with <issue> <when it merged> <words>: the comment first, then the closing. If the closing failed last time, the
# comment is already there and isn't left twice.
close_with() {
  local told
  told=$(gh api --paginate "repos/$REPO/issues/$1/comments?per_page=100" | jq -rs --arg bot "$BOT" --arg merged "$2" '
    any(.[][]; .user.login == $bot and .created_at > $merged and (.body | startswith("<!-- factory:live -->")))')
  if [ "$told" != true ]; then
    printf '%s\n' '<!-- factory:live -->' "$3" '' \
      "If it isn't right, say what is wrong in a comment and reopen this issue. The factory starts on it again within the hour." | comment "$1"
  fi
  gh api --method PATCH "repos/$REPO/issues/$1" -f state=closed -f state_reason=completed --silent
  say "Closed #$1: $3"
}

while read -r issue pr sha at; do
  [ -n "$issue" ] || continue
  if [ -n "${live:-}" ]; then
    where=$(gh api "repos/$REPO/compare/$sha...$live" --jq .status)
    if [ "$where" = ahead ] || [ "$where" = identical ]; then
      close_with "$issue" "$at" "This is live now, so you can try it. #$pr is in [what CI last published](${GITHUB_SERVER_URL:-https://github.com}/$REPO/actions/runs/$run)."
      continue
    fi
  fi
  # CI starts no run for a change to guides alone, so nothing would ever publish it. A run can take a moment to appear.
  started=$(gh api "repos/$REPO/actions/workflows/ci.yml/runs?head_sha=$sha&event=push&per_page=1" --jq .total_count)
  if [ "$started" -eq 0 ] && jq -en --arg at "$at" '($at | fromdate) < (now - 900)' >/dev/null; then
    close_with "$issue" "$at" "This is done. #$pr is merged, and it changes nothing in the app, so there was nothing to publish."
    continue
  fi
  say "#$issue: #$pr is merged but not published yet."
done <<<"$waiting"
