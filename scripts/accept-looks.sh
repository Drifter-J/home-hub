#!/bin/sh
# Fetches the pictures CI drew for the commit you are on, when its Looks job failed.
# Look through them with `git diff` or on the pull request, then commit them.
# They come from CI because a Mac draws letters slightly differently.
set -e
cd "$(dirname "$0")/.."
commit=$(git rev-parse HEAD)
run=$(gh run list --workflow ci.yml --commit "$commit" --limit 1 --json databaseId --jq '.[0].databaseId // empty')
if [ -z "$run" ]; then
  echo "CI hasn't run for this commit. Push it first." >&2
  exit 1
fi
folder=$(mktemp -d)
trap 'rm -rf "$folder"' EXIT
if ! gh run download "$run" --name new-pictures --dir "$folder"; then
  echo "No new pictures. Either the Looks job is still running, or every picture matched." >&2
  exit 1
fi
mkdir -p tests/looks/pictures
cp "$folder"/*.png tests/looks/pictures/
git status --short tests/looks/pictures
