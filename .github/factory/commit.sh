#!/usr/bin/env bash
# Turns what the builder left in the working folder into the one commit of the pull request, and packs it for the
# job that pushes. This job can't push: it holds no token that can write. Runs no model.
# Needs ISSUE.
. "$(dirname "$0")/lib.sh"
number "$ISSUE"
outbox="$RUNNER_TEMP/factory/out"
branch="factory/issue-$ISSUE"

if [ -s "$outbox/stopped.md" ]; then
  say "The builder stopped. The next job tells the owner why."
  exit 0
fi
[ -s "$outbox/commit-message.txt" ] || die "The builder left no commit message."

# The builder never draws pictures: CI does, and the reviewer looks at them. Put back whatever it touched.
git checkout --quiet HEAD -- tests/looks/pictures
git clean --quiet -fd -- tests/looks/pictures

# One commit on top of main, whatever was on the branch before.
base=$(git merge-base origin/main HEAD)
git reset --quiet --soft "$base"
git add --all
if git diff --cached --quiet; then
  die "The builder changed nothing."
fi
if git diff --cached -U0 | grep -qE '^\+(<<<<<<<|>>>>>>>) '; then
  die "The builder left a clash with main unsettled."
fi
# This message ends up on main, where a closing word would close the issue before its change is live.
without_closing <"$outbox/commit-message.txt" | git commit --quiet --file -
git branch --force "$branch" HEAD
git bundle create "$outbox/commit.bundle" "$base..$branch"
say "Packed $(git log -1 --format='%h %s')"
