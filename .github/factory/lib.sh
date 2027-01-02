#!/usr/bin/env bash
# Shared by the factory's scripts. They always run from main's copy of this folder, never from a factory branch.
# Everything read from GitHub here is data: it goes through jq and quoted variables, and is never run.
# shellcheck disable=SC2034  # the scripts that load this use the values below
set -euo pipefail

REPO=${GITHUB_REPOSITORY:?}
OWNER=${GITHUB_REPOSITORY_OWNER:?}
BOT="${FACTORY_APP_SLUG:-}[bot]"
RUN_URL="${GITHUB_SERVER_URL:-https://github.com}/$REPO/actions/runs/${GITHUB_RUN_ID:-}"

# The limits. A round is one more go by the builder after a failed check or review.
MAX_FIX_ROUNDS=5
# One more than it should need: the first can go on pictures taken while another check was failing too.
MAX_PICTURE_ROUNDS=3
MAX_UPDATES=2
# CI's jobs that must pass. `ci-guides.yml` reports the same names for a change CI skips.
CHECKS='["Lint","Build","Flows","Looks","Coverage"]'
# What the factory never changes: the rules it works to, and every file that runs or is read where CI holds a
# Cloudflare or Supabase secret. That takes in `.npmrc`, which says where `npx` fetches from, `.env` files, which
# Wrangler reads its own settings from, and `node_modules`, where `npx` looks before it fetches anything, with the
# `.gitignore` that keeps it out of git. `triage.md` and `build.md` say the same in words.
KEPT_OUT='^(\.github/|\.claude/|CLAUDE\.md$|supabase/|scripts/|tests/flows/tutorial-page\.mjs$)|(^|/)node_modules(/|$)|(^|/)(wrangler\.(json|jsonc|toml)|\.npmrc|\.gitignore|\.env[^/]*|\.dev\.vars[^/]*)$'

die() {
  echo "::error::$*" >&2
  exit 1
}

say() {
  echo "$*" >>"${GITHUB_STEP_SUMMARY:-/dev/stdout}"
}

# Only for values this script made itself: a number, a commit or one of its own words.
out() {
  echo "$1=$2" >>"${GITHUB_OUTPUT:-/dev/stdout}"
}

number() {
  [[ ${1:-} =~ ^[1-9][0-9]{0,8}$ ]] || die "Not an issue number: '${1:-}'"
}

need_bot() {
  [ -n "${FACTORY_APP_SLUG:-}" ] || die "Add the FACTORY_APP_SLUG variable. README.md says how."
}

# comment <issue or pull request>, with the words on standard input.
comment() {
  gh api --method POST "repos/$REPO/issues/$1/comments" -F body=@- --silent
}

labels() {
  gh api "repos/$REPO/issues/$1" --jq '[.labels[].name]'
}

has() {
  jq -e --arg label "$2" 'index($label) != null' <<<"$1" >/dev/null
}

# The open pull request the factory made for a branch, as JSON, or nothing.
pull_request() {
  need_bot
  gh api "repos/$REPO/pulls?state=open&base=main&head=$OWNER:$1" |
    jq -c --arg bot "$BOT" --arg repo "$REPO" --arg branch "$1" \
      'map(select(.user.login == $bot and .head.repo.full_name == $repo and .head.ref == $branch))[0] // empty'
}

# waiting_to_publish <issue>: the factory's merged pull request that an open issue is waiting to see published, as
# `<number> <commit on main> <when it merged>`, or nothing. Reopening the issue, or putting `factory` on it again, after
# the merge asks for more work, so then it isn't waiting.
waiting_to_publish() {
  need_bot
  local merged events lost="GitHub didn't say whether #$1 has been merged."
  merged=$(gh api "repos/$REPO/pulls?state=closed&base=main&head=$OWNER:factory/issue-$1&per_page=100" |
    jq -c --arg bot "$BOT" --arg repo "$REPO" \
      'map(select(.user.login == $bot and .head.repo.full_name == $repo and .merged_at != null)) | max_by(.merged_at) // empty') || die "$lost"
  [ -n "$merged" ] || return 0
  events=$(gh api --paginate "repos/$REPO/issues/$1/events?per_page=100" | jq -s 'add // []') || die "$lost"
  jq -r --slurpfile events <(echo "$events") '
    ($events[0] | map(select(.event == "reopened" or (.event == "labeled" and .label.name == "factory")) | .created_at) | max // "") as $asked
    | select(.merged_at > $asked) | "\(.number) \(.merge_commit_sha) \(.merged_at)"' <<<"$merged" || die "$lost"
}

# without_closing: standard input with the words that make GitHub close an issue on merging, such as "Closes #1", put as
# "for #1". The issue has to stay open until its change is live: `live.sh` closes it then.
without_closing() {
  perl -pe 's{\b(?:close[sd]?|fix(?:es|ed)?|resolve[sd]?)\b:?\s*(?=(?:[\w.-]+/[\w.-]+)?#\d|https://github\.com/\S+/(?:issues|pull)/\d)}{for }gi'
}

# Whether someone may run the factory: the owner, or a person the owner gave write access. Never an app: the name of
# one has brackets in it. If GitHub doesn't answer, the answer is no.
can_run() {
  [ "$1" != "$OWNER" ] || return 0
  [[ $1 =~ ^[A-Za-z0-9-]+$ ]] || return 1
  local access
  access=$(gh api "repos/$REPO/collaborators/$1/permission" --jq .permission) || {
    echo "::warning::GitHub didn't say what access $1 has, so their click doesn't count." >&2
    return 1
  }
  [ "$access" = admin ] || [ "$access" = write ]
}

# last_click <issue> <labeled or unlabeled> <label>: when someone who may run the factory last did that, or nothing.
last_click() {
  local clicks at who
  clicks=$(gh api --paginate "repos/$REPO/issues/$1/events?per_page=100" | jq -rs --arg event "$2" --arg label "$3" '
    [.[][] | select(.event == $event and .label.name == $label and .actor != null)]
    | group_by(.actor.login) | map(max_by(.created_at)) | sort_by(.created_at) | reverse | .[] | "\(.created_at) \(.actor.login)"')
  while read -r at who; do
    if [ -n "$who" ] && can_run "$who"; then
      echo "$at"
      return 0
    fi
  done <<<"$clicks"
}

# Whether the factory opened an issue itself. Two scripts do, and nothing else opens an issue as the factory:
# `main-failed.sh`, for CI on main, and `elsewhere.sh`, for a repair the reviewer wants on its own. A pull request is
# never one.
own_issue() {
  need_bot
  gh api "repos/$REPO/issues/$1" | jq -e --arg bot "$BOT" '(.pull_request | not) and .user.login == $bot
    and ((.body // "") | startswith("<!-- factory:main ") or startswith("<!-- factory:elsewhere "))' >/dev/null
}

# Whether someone who may run the factory put the `factory` label on an issue, or the factory opened it itself.
# Nobody else's click lets one in.
let_in() {
  local at
  if own_issue "$1"; then
    return 0
  fi
  at=$(last_click "$1" labeled factory)
  [ -n "$at" ]
}

# people_say <pull request> <commit>: `approved`, `other` or `none`, from the last review each person who may run the
# factory gave, if it is of that commit. One of them asking for changes outweighs another's approval.
people_say() {
  local reviews state who said=none
  reviews=$(gh api --paginate "repos/$REPO/pulls/$1/reviews?per_page=100" | jq -rs --arg sha "$2" '
    [.[][] | select(.user != null and (.state == "APPROVED" or .state == "CHANGES_REQUESTED" or .state == "DISMISSED"))]
    | group_by(.user.login) | map(max_by(.submitted_at)) | .[] | select(.commit_id == $sha) | "\(.state) \(.user.login)"')
  while read -r state who; do
    if [ -z "$who" ] || ! can_run "$who"; then
      continue
    fi
    case $state in
      CHANGES_REQUESTED)
        echo other
        return 0
        ;;
      APPROVED) said=approved ;;
      *) [ "$said" = approved ] || said=other ;;
    esac
  done <<<"$reviews"
  echo "$said"
}

# unheard <issue> <pull request>: whether the owner, or a person given access, wrote something the builder hasn't
# answered yet: a comment on either, or a review that doesn't approve. The builder is given all of it each time it starts,
# so what counts is when its last go that ended in a push began. A go that failed has answered nothing.
# `issue-text.sh` picks people the same way. If the two differed, the builder could be sent back for words it never gets.
unheard() {
  need_bot
  local on_issue on_pr reviews answer lost="GitHub didn't say what people wrote."
  on_issue=$(gh api --paginate "repos/$REPO/issues/$1/comments?per_page=100" | jq -s 'add // []') || die "$lost"
  on_pr=$(gh api --paginate "repos/$REPO/issues/$2/comments?per_page=100" | jq -s 'add // []') || die "$lost"
  reviews=$(gh api --paginate "repos/$REPO/pulls/$2/reviews?per_page=100" | jq -s 'add // []') || die "$lost"
  # An error is never taken for silence: that could merge over what somebody said.
  answer=$(jq -n --arg owner "$OWNER" --arg bot "$BOT" --slurpfile on_issue <(echo "$on_issue") \
    --slurpfile on_pr <(echo "$on_pr") --slurpfile reviews <(echo "$reviews") '
    def theirs: .user.type == "User" and (.user.login == $owner or .author_association == "COLLABORATOR");
    def last_of($start): map(select(.user.login == $bot and (.body // "" | startswith($start))) | .created_at) | max // "";
    ($on_pr[0] | last_of("Pushed ")) as $pushed
    | ($on_pr[0] | map(select(.created_at <= $pushed)) | last_of("<!-- factory:fix -->")) as $go
    | ([$go, ($on_issue[0] | last_of("<!-- factory:start -->"))] | max) as $build
    | any($on_issue[0][]; theirs and .created_at > $build)
      or any($on_pr[0][]; theirs and .created_at > $go)
      or any($reviews[0][]; theirs and (.state == "COMMENTED" or .state == "CHANGES_REQUESTED") and .submitted_at > $go)') || die "$lost"
  [ "$answer" = true ]
}

# still_asking <pull request>: each person GitHub won't merge it without, one to a line: whoever's last review asked for
# changes, and whoever began a conversation on a line that isn't resolved. Only they can settle either.
still_asking() {
  local reviews threads who lost="GitHub didn't say who still asks for changes."
  reviews=$(gh api --paginate "repos/$REPO/pulls/$1/reviews?per_page=100" | jq -rs '
    [.[][] | select(.user != null and (.state == "APPROVED" or .state == "CHANGES_REQUESTED" or .state == "DISMISSED"))]
    | group_by(.user.login) | map(max_by(.submitted_at)) | .[] | select(.state == "CHANGES_REQUESTED") | .user.login') || die "$lost"
  # shellcheck disable=SC2016  # the dollars are GraphQL's
  threads=$(gh api graphql --paginate -f owner="${REPO%/*}" -f name="${REPO#*/}" -F pr="$1" -f query='
    query($owner: String!, $name: String!, $pr: Int!, $endCursor: String) {
      repository(owner: $owner, name: $name) { pullRequest(number: $pr) { reviewThreads(first: 100, after: $endCursor) {
        pageInfo { hasNextPage endCursor }
        nodes { isResolved comments(first: 1) { nodes { author { login } } } }
      } } }
    }' | jq -r '.data.repository.pullRequest.reviewThreads.nodes[] | select(.isResolved | not) | .comments.nodes[0].author.login // empty') || die "$lost"
  while read -r who; do
    if [ -n "$who" ] && can_run "$who"; then
      echo "$who"
    fi
  done < <(printf '%s\n' "$reviews" "$threads" | sort -u)
}

# triage_said <issue>: how triage read the issue and what it assumed, from the factory's own comment that started the
# last build, or nothing.
triage_said() {
  need_bot
  gh api --paginate "repos/$REPO/issues/$1/comments?per_page=100" | jq -rs --arg bot "$BOT" '
    [.[][] | select(.user.login == $bot and (.body | startswith("<!-- factory:start -->")))] | last | .body // ""'
}

# rounds <issue> <pull request> <kind>: how many comments of one kind the factory has left on a pull request since
# a person last took `needs-human` off its issue. Both are on GitHub, so the count is right even when the run that
# click started was lost.
rounds() {
  need_bot
  local resumed
  resumed=$(last_click "$1" unlabeled needs-human)
  gh api --paginate "repos/$REPO/issues/$2/comments?per_page=100" |
    jq -s --arg bot "$BOT" --arg kind "$3" --arg resumed "$resumed" '
      [.[][] | select(.user.login == $bot and .created_at > $resumed and (.body | startswith("<!-- factory:\($kind) -->")))] | length'
}

# working <issue>, and not_working <issue>: put `in-progress` on an issue and take it off. The label only shows people
# what is going on: nothing here decides by it, so a failure to change it stops nothing.
working() {
  gh api --method POST "repos/$REPO/issues/$1/labels" -f 'labels[]=in-progress' --silent ||
    echo "::warning::Couldn't put in-progress on #$1." >&2
}

not_working() {
  has "$(labels "$1")" in-progress || return 0
  gh api --method DELETE "repos/$REPO/issues/$1/labels/in-progress" --silent ||
    echo "::warning::Couldn't take in-progress off #$1." >&2
}

# stop <issue> <pull request or ''> <why>: label it and tell the owner. Once is enough.
stop() {
  not_working "$1"
  if has "$(labels "$1")" needs-human; then
    return 0
  fi
  gh api --method POST "repos/$REPO/issues/$1/labels" -f 'labels[]=needs-human' --silent
  printf '%s\n' '<!-- factory:stopped -->' "@$OWNER the factory has stopped here${2:+, at #$2}." '' "$3" '' \
    "When that is sorted, take the \`needs-human\` label off this issue and it carries on. [What it was doing]($RUN_URL)" |
    comment "$1"
  say "Stopped on #$1: $3"
}

# start_round <issue> <pull request> <why>: counts one more go by the builder, or stops when it has had them all.
start_round() {
  local had
  had=$(rounds "$1" "$2" fix)
  if [ "$had" -ge "$MAX_FIX_ROUNDS" ]; then
    stop "$1" "$2" "It has had $MAX_FIX_ROUNDS goes at putting this right, and $3."
    return 1
  fi
  working "$1"
  printf '%s\n' '<!-- factory:fix -->' "Go $((had + 1)) of $MAX_FIX_ROUNDS at putting it right: $3. [Follow it]($RUN_URL)" |
    comment "$2"
}

# CI's verdict on a commit: `pass`, `wait` while a check is missing or running, or `fail Looks,Flows`.
checks_state() {
  gh api --paginate "repos/$REPO/commits/$1/check-runs?per_page=100" | jq -rs --argjson names "$CHECKS" '
    [.[].check_runs[] | select(.app.slug == "github-actions" and (.name as $name | $names | index($name)))]
    | group_by(.name) | map(max_by(.id)) as $latest
    | if ($latest | map(select(.status == "completed")) | length) < ($names | length) then "wait"
      else ($latest | map(select(.conclusion != "success") | .name)) as $failed
      | if ($failed | length) == 0 then "pass" else "fail " + ($failed | join(",")) end
      end'
}

# job_log <job's number>: the whole log of one of CI's jobs. Newer versions of `gh` refuse to print Playwright's
# colours unless told to, and older ones don't know the flag, so it is tried both ways.
job_log() {
  {
    gh api --allow-escape-sequences "repos/$REPO/actions/jobs/$1/logs" 2>/dev/null ||
      gh api "repos/$REPO/actions/jobs/$1/logs" 2>/dev/null
  } | sed '/##\[group\]Run .*--update-snapshots/,$d'
}

# The reviewer's verdict on a commit: `success`, `failure` or `none`. Only the factory's own status counts.
review_state() {
  need_bot
  gh api "repos/$REPO/commits/$1/statuses?per_page=100" |
    jq -r --arg bot "$BOT" 'map(select(.context == "Factory review" and .creator.login == $bot))[0].state // "none"'
}

# clashes <pull request>: whether GitHub says it can't be merged because it clashes with main. GitHub works that out
# after it is asked, so the first answer can be empty. Still empty after a few tries counts as no.
clashes() {
  local answer
  for _ in 1 2 3 4 5; do
    answer=$(gh api "repos/$REPO/pulls/$1" --jq .mergeable)
    case $answer in
      true) return 1 ;;
      false) return 0 ;;
    esac
    sleep "${PAUSE:-5}"
  done
  return 1
}

# Commits made here are the factory's own.
be_the_bot() {
  need_bot
  local id
  id=$(gh api "users/${FACTORY_APP_SLUG}%5Bbot%5D" --jq .id)
  export GIT_AUTHOR_NAME=$BOT GIT_COMMITTER_NAME=$BOT
  export GIT_AUTHOR_EMAIL="$id+$BOT@users.noreply.github.com" GIT_COMMITTER_EMAIL="$id+$BOT@users.noreply.github.com"
}

# push_branch <commit> <branch> <the commit it must replace, or ''>. Only ever a factory branch.
push_branch() {
  [[ $2 =~ ^factory/issue-[1-9][0-9]*$ ]] || die "Not a factory branch: $2"
  local login
  login=$(printf 'x-access-token:%s' "$GH_TOKEN" | base64 | tr -d '\n')
  echo "::add-mask::$login"
  git -c "http.https://github.com/.extraheader=AUTHORIZATION: basic $login" \
    push --quiet --force-with-lease="refs/heads/$2:$3" "https://github.com/$REPO.git" "$1:refs/heads/$2"
}
