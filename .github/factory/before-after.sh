#!/usr/bin/env bash
# Writes the `## Before and after` section of a pull request from the pictures that differ between two commits, as
# `.claude/rules/before-after.md` lays it out. It replaces the section that is there. When no picture differs it
# leaves the description alone: the builder's own line about that stands.
# The first changed picture of each part is open, and so is every new or removed one. The rest are folded away, as
# one change is often on many screens. Nothing here has judged them, and the fold says so.
# Usage: bash before-after.sh <pull request> <base commit> <head commit>, in a copy that has both commits.
. "$(dirname "$0")/lib.sh"
pr=$1
base=$2
head=$3
number "$pr"

changes=$(git diff --name-status --no-renames "$base" "$head" -- tests/looks/pictures/)
if [ -z "$changes" ]; then
  say "No picture changed, so the description is as the builder wrote it."
  exit 0
fi

raw="https://raw.githubusercontent.com/$REPO"
section=$(mktemp)
folded=$(mktemp)
folds=0
parts=" "
{
  echo '## Before and after'
  echo
  echo "Pictures from \`tests/looks/pictures/\`: before at \`$base\`, after at \`$head\`."
  echo
  while IFS=$'\t' read -r kind path; do
    name=$(basename "$path" .png)
    [[ $name =~ ^[A-Za-z0-9._-]+$ ]] || continue
    before="<img alt=\"$name before\" width=\"160\" src=\"$raw/$base/tests/looks/pictures/$name.png\">"
    case $kind in
      M)
        entry=$(printf '**%s**: before, then after\n\n%s <img alt="%s after" width="160" src="%s">' "$name" "$before" "$name" "$raw/$head/tests/looks/pictures/$name.png")
        part=${name%%--*}
        if [[ $parts == *" $part "* ]]; then
          printf '%s\n\n' "$entry" >>"$folded"
          folds=$((folds + 1))
        else
          parts+="$part "
          printf '%s\n\n' "$entry"
        fi
        ;;
      A) printf '**%s**: new\n\n<img alt="%s" width="160" src="%s">\n\n' "$name" "$name" "$raw/$head/tests/looks/pictures/$name.png" ;;
      D) printf '**%s**: removed\n\n%s\n\n' "$name" "$before" ;;
    esac
  done <<<"$changes"
  if [ "$folds" -gt 0 ]; then
    printf '<details>\n<summary>%s more changed pictures of the same parts, which nobody has looked at yet</summary>\n\n' "$folds"
    cat "$folded"
    printf '</details>\n\n'
  fi
  # The address comes from CI's own comment, and is left out until that is there.
  storybook=$(gh api --paginate "repos/$REPO/issues/$pr/comments?per_page=100" | jq -rs '
    [.[][] | select(.user.login == "github-actions[bot]" and (.body | startswith("<!-- storybook-link -->")))][0].body // ""
    | [scan("\\[Open Storybook\\]\\((https://[A-Za-z0-9./_-]+)\\)")][0][0] // ""')
  if [ -n "$storybook" ]; then
    echo "[Storybook for this pull request]($storybook)"
  fi
} >"$section"

# The section goes last, above the attribution line if there is one.
body=$(mktemp)
gh api "repos/$REPO/pulls/$pr" --jq '.body // ""' | tr -d '\r' >"$body"
awk -v section="$section" '
  function write() { while ((getline line < section) > 0) print line; close(section); written = 1 }
  /^## Before and after[[:space:]]*$/ { old = 1; next }
  old && (/^## / || /^🤖/) { old = 0 }
  /^🤖/ && !written { write(); print "" }
  !old { print }
  END { if (!written) { print ""; write() } }
' "$body" | cat -s >"$body.new"
gh api --method PATCH "repos/$REPO/pulls/$pr" -F body=@"$body.new" --silent
say "Wrote the before and after section: $(wc -l <<<"$changes" | tr -d ' ') pictures."

# One before and one after link, to see that each answers with a picture. A warning only: the file server can lag.
grep -o 'https://raw[^"]*' "$section" | sed -n '1p;$p' | while read -r link; do
  answer=$(curl -sI -m 20 --retry 3 --retry-delay 5 "$link" || true)
  grep -qi '^content-type: image/png' <<<"$answer" || echo "::warning::$link doesn't answer with a picture yet."
done
