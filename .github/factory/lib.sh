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
MAX_STARTS_A_DAY=5
MAX_FIX_ROUNDS=2
MAX_PICTURE_ROUNDS=2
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

# Whether the owner put the `factory` label on an issue. Nobody else's click lets one in.
let_in_by_owner() {
  gh api --paginate "repos/$REPO/issues/$1/events?per_page=100" | jq -es --arg owner "$OWNER" \
    '[.[][] | select(.event == "labeled" and .label.name == "factory" and .actor.login == $owner)] | length > 0' >/dev/null
}

# rounds <issue> <pull request> <kind>: how many comments of one kind the factory has left on a pull request since
# the owner last took `needs-human` off its issue. Both are on GitHub, so the count is right even when the run that
# click started was lost.
rounds() {
  need_bot
  local resumed
  resumed=$(gh api --paginate "repos/$REPO/issues/$1/events?per_page=100" | jq -rs --arg owner "$OWNER" \
    '[.[][] | select(.event == "unlabeled" and .label.name == "needs-human" and .actor.login == $owner) | .created_at] | max // ""')
  gh api --paginate "repos/$REPO/issues/$2/comments?per_page=100" |
    jq -s --arg bot "$BOT" --arg kind "$3" --arg resumed "$resumed" '
      [.[][] | select(.user.login == $bot and .created_at > $resumed and (.body | startswith("<!-- factory:\($kind) -->")))] | length'
}

# stop <issue> <pull request or ''> <why>: label it and tell the owner. Once is enough.
stop() {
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

# The reviewer's verdict on a commit: `success`, `failure` or `none`. Only the factory's own status counts.
review_state() {
  need_bot
  gh api "repos/$REPO/commits/$1/statuses?per_page=100" |
    jq -r --arg bot "$BOT" 'map(select(.context == "Factory review" and .creator.login == $bot))[0].state // "none"'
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
