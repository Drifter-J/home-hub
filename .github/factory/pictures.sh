#!/usr/bin/env bash
# When Looks failed: takes the pictures CI drew for the pull request's commit, as `scripts/accept-looks.sh`
# does, and adds them to its one commit. Nothing here judges them. The reviewer looks at them next.
# This job holds the factory's token, so the pictures are only copied, and nothing from the branch is run.
# Run at main, with all of its history. Needs ISSUE, PR and SHA, and FAILED, the checks that failed.
. "$(dirname "$0")/lib.sh"
number "$ISSUE"
number "$PR"
[[ $SHA =~ ^[0-9a-f]{40}$ ]] || die "Not a commit."
branch="factory/issue-$ISSUE"
out next none

to_the_builder() {
  say "$1"
  if start_round "$ISSUE" "$PR" "CI failed: $FAILED, and there was no new picture to take"; then
    out next fix
  fi
  exit 0
}

work=$(mktemp -d)
run=$(gh api "repos/$REPO/actions/runs?head_sha=$SHA&event=pull_request&per_page=100" \
  --jq '[.workflow_runs[] | select(.path == ".github/workflows/ci.yml")] | max_by(.run_number) | .id // empty')
if [ -z "$run" ] || ! gh run download "$run" --repo "$REPO" --name new-pictures --dir "$work/new" 2>/dev/null; then
  to_the_builder "CI drew no new pictures."
fi

git fetch --quiet --no-tags origin "$SHA"
git worktree add --quiet --detach "$work/tree" "$SHA"
# The folder must be a real one in the branch, so that a link there can't send the copies somewhere else.
folder="$work/tree/tests/looks/pictures"
if [ -L "$work/tree/tests" ] || [ -L "$work/tree/tests/looks" ] || [ -L "$folder" ]; then
  stop "$ISSUE" "$PR" "The branch has a link where the pictures' folder should be."
  exit 1
fi
mkdir -p "$folder"
shopt -s nullglob
for picture in "$work/new"/*; do
  name=$(basename "$picture")
  if ! [[ $name =~ ^[a-z0-9][a-z0-9-]*\.png$ ]] || [ -L "$picture" ] || [ ! -f "$picture" ] ||
    [ "$(head -c 8 "$picture" | od -An -tx1 | tr -d ' \n')" != 89504e470d0a1a0a ]; then
    stop "$ISSUE" "$PR" "CI's new pictures hold something that isn't a picture: $(head -c 80 <<<"$name")"
    exit 1
  fi
  rm -f -- "$folder/$name"
  cp "$picture" "$folder/$name"
done

git -C "$work/tree" add -- tests/looks/pictures
if git -C "$work/tree" diff --cached --quiet; then
  to_the_builder "CI's pictures are the ones already there."
fi

be_the_bot
git -C "$work/tree" commit --quiet --amend --no-edit
new=$(git -C "$work/tree" rev-parse HEAD)
push_branch "$new" "$branch" "$SHA"
bash "$(dirname "$0")/before-after.sh" "$PR" "$(git merge-base origin/main "$new")" "$new"
printf '%s\n' '<!-- factory:pictures -->' \
  "CI drew new pictures for ${SHA:0:7}, and they are in ${new:0:7} now. They are in the description, and the reviewer looks at them once CI has passed. [The run]($RUN_URL)" |
  comment "$PR"
say "Took CI's pictures into ${new:0:7}."
