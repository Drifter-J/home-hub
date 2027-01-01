#!/usr/bin/env bash
# Acts on what the triage model answered. Runs no model.
# Needs ISSUE, VERDICT (the model's JSON) and COST.
. "$(dirname "$0")/lib.sh"
number "$ISSUE"
out build false

decision=$(jq -r '.decision // empty' <<<"${VERDICT:-}" 2>/dev/null || true)
message=$(jq -r '.message // ""' <<<"${VERDICT:-}" 2>/dev/null || true)
cost=${COST:+ Triage: $COST.}

case $decision in
  build)
    # The builder and the reviewer read this comment, and `push.sh` copies what follows the second marker into the
    # pull request. So each assumption is kept to one line, and can't hold a marker of its own.
    assumptions=$(jq -r '(.assumptions // [])[] | gsub("<!--|-->"; "") | gsub("\\s+"; " ") | "- \(.)"' <<<"$VERDICT")
    printf '%s\n' '<!-- factory:start -->' "Building this now. [Follow it]($RUN_URL)" '' "$message" '' "$cost" '' \
      '<!-- factory:assumptions -->' '## Assumptions' '' "${assumptions:-None: the issue says it all.}" | comment "$ISSUE"
    out build true
    ;;
  stop)
    stop "$ISSUE" '' "$(printf '%s\n' 'This one needs a person:' '' "$message" '' "$cost")"
    ;;
  *)
    stop "$ISSUE" '' "The triage step gave no answer.$cost"
    exit 1
    ;;
esac
