#!/usr/bin/env bash
# Checks the commit the builder packed, pushes it to the issue's branch and opens or updates the draft pull request.
# This job holds the factory's token, so it runs nothing from the commit: it only reads it with git. Runs no model.
# Run at main, with all of its history. Needs ISSUE, COST and INBOX, the folder with the builder's files.
. "$(dirname "$0")/lib.sh"
number "$ISSUE"
branch="factory/issue-$ISSUE"
pr=$(pull_request "$branch" | jq -r '.number // empty')

refuse() {
  stop "$ISSUE" "$pr" "The builder's work was not pushed: $1"
  exit 1
}

if [ -s "$INBOX/stopped.md" ]; then
  stop "$ISSUE" "$pr" "$(printf '%s\n' 'The builder stopped:' '' "$(head -c 4000 "$INBOX/stopped.md")")"
  exit 0
fi
[ -s "$INBOX/commit.bundle" ] || die "The builder packed no commit."

git -c fetch.fsckObjects=true fetch --quiet --no-tags "$INBOX/commit.bundle" "refs/heads/$branch"
sha=$(git rev-parse FETCH_HEAD)
[ "$(git rev-list --parents -n 1 "$sha" | wc -w)" -eq 2 ] || refuse "it isn't one plain commit."
base=$(git rev-parse "$sha^")
git merge-base --is-ancestor "$base" origin/main || refuse "it doesn't start from main."

# Git puts quotes round a name with an accent, a quote or a control character in it, which would hide its folder
# from the check below. Nothing here needs such a name.
files=$(git -c core.quotePath=true diff --name-only --no-renames "$base" "$sha")
odd=$(grep '^"' <<<"$files" | head -n 5 | tr '\n' ' ' || true)
[ -z "$odd" ] || refuse "it has files with unusual characters in their names: $odd"
kept_out=$(grep -E "$KEPT_OUT" <<<"$files" | head -n 5 | tr '\n' ' ' || true)
[ -z "$kept_out" ] || refuse "it changes files the factory leaves to a person: $kept_out"

packages() {
  git show "$1:package.json" |
    jq -r '[.dependencies, .devDependencies, .optionalDependencies, .peerDependencies] | map(select(.) | keys) | add // [] | unique | .[]'
}
added=$(LC_ALL=C comm -13 <(packages "$base" | LC_ALL=C sort) <(packages "$sha" | LC_ALL=C sort) | head -n 5 | tr '\n' ' ')
[ -z "$added" ] || refuse "it adds a package, which CLAUDE.md says to ask about first: $added"

title=$(git log -1 --format=%s "$sha")
shape='^(feat|fix|docs|test|refactor|perf|style|build|ci|chore)(\([a-z]+\))?!?: [a-z0-9].*[^.]$'
if ! [[ $title =~ $shape ]] || [ "${#title}" -gt 72 ]; then
  refuse "its first line doesn't follow the commit rules: $(head -c 100 <<<"$title")"
fi

old=$(git ls-remote "https://github.com/$REPO.git" "refs/heads/$branch" | cut -f 1)
push_branch "$sha" "$branch" "$old"

# The line that names the issue goes first: the pictures' section has to stay last. It doesn't close a person's issue:
# `live.sh` does, once the change is live and they can try it. The factory's own issue, for a failed CI run, closes on
# merging: nobody is waiting to try it, and while it is open `main-failed.sh` opens no other for the same job.
body=$(mktemp)
if own_issue "$ISSUE"; then
  printf 'Closes #%s\n\n' "$ISSUE" >"$body"
else
  printf 'For #%s\n\n' "$ISSUE" >"$body"
fi
# What triage assumed goes above the builder's words, so that it is the first thing a person reads.
assumptions=$(triage_said "$ISSUE" | sed '1,/^<!-- factory:assumptions -->/d' | head -c 10000)
if [ -n "$assumptions" ]; then
  printf '%s\n\n## The change\n\n' "$assumptions" | without_closing >>"$body"
fi
if [ -s "$INBOX/pr-body.md" ]; then
  head -c 30000 "$INBOX/pr-body.md" | without_closing >>"$body"
fi
if [ -z "$pr" ]; then
  pr=$(gh api --method POST "repos/$REPO/pulls" -f title="$title" -f head="$branch" -f base=main -F body=@"$body" -F draft=true --jq .number)
else
  gh api --method PATCH "repos/$REPO/pulls/$pr" -f title="$title" -F body=@"$body" --silent
fi

bash "$(dirname "$0")/before-after.sh" "$pr" "$base" "$sha"
# `unheard` in `lib.sh` knows a go that ended well by this comment's first word.
printf '%s\n' "Pushed ${sha:0:7}. CI checks it next, then a separate reviewer.${COST:+ Build: $COST.} [The run]($RUN_URL)" | comment "$pr"
say "Pushed ${sha:0:7} to #$pr."
