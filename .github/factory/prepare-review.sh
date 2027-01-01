#!/usr/bin/env bash
# Lays out what the reviewer may see, in a folder of its own: the owner's words, triage's reading of them, the
# change, and main's rules and mockups. Nothing from the builder but the change itself. The folder is not a copy of the project, so nothing in
# the change can set up or steer the reviewer's session. Holds a token that can only read.
# Run at main, with all of its history. Needs ISSUE, PR and SHA.
. "$(dirname "$0")/lib.sh"
number "$ISSUE"
number "$PR"
[[ $SHA =~ ^[0-9a-f]{40}$ ]] || die "Not a commit."
desk="$RUNNER_TEMP/review"
mkdir -p "$desk/after" "$desk/.claude"

git fetch --quiet --no-tags origin "$SHA"
base=$(git merge-base origin/main "$SHA")
git diff --no-color --name-status "$base" "$SHA" >"$desk/changed-files.txt"
# Pictures and the lock file say nothing a reviewer can read.
git diff --no-color "$base" "$SHA" -- . ':(exclude)tests/looks/pictures' ':(exclude)package-lock.json' | head -c 1500000 >"$desk/change.diff"

# The pictures as they were, for each one that changed or went. `after/` has them as they are now.
mkdir -p "$desk/before"
git diff --name-only --no-renames --diff-filter=MD "$base" "$SHA" -- tests/looks/pictures/ | while read -r picture; do
  git show "$base:$picture" >"$desk/before/$(basename "$picture")"
done

# The rules and mockups are main's, so a change can't loosen the rules it is held to.
cp CLAUDE.md "$desk/CLAUDE.md"
cp -R .claude/rules "$desk/.claude/rules"
cp -R design "$desk/design"
# The files as the change leaves them, to read around the change. Not the ones above.
git archive "$SHA" | tar -x -C "$desk/after"
rm -rf "$desk/after/.claude" "$desk/after/.github" "$desk/after/CLAUDE.md" "$desk/after/design" "$desk/after/.mcp.json"

bash "$(dirname "$0")/issue-text.sh" "$ISSUE" "$desk/issue.md" "$PR"
triage_said "$ISSUE" >"$desk/triage.md"

{
  cat "$(dirname "$0")/review.md"
  printf '\n## This run\n\nThe pull request is number %s, for issue %s, at commit %s.\n' "$PR" "$ISSUE" "$SHA"
} >"$desk/prompt.md"
