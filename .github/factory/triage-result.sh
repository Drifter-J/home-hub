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
    printf '%s\n' '<!-- factory:start -->' "Building this now. [Follow it]($RUN_URL)" '' "$message" '' "$cost" | comment "$ISSUE"
    out build true
    ;;
  ask)
    stop "$ISSUE" '' "$(printf '%s\n' 'Before it can build this, it needs to know:' '' "$message" '' "Answer in a comment here.$cost")"
    ;;
  stop)
    stop "$ISSUE" '' "$(printf '%s\n' 'This one needs a person:' '' "$message" '' "$cost")"
    ;;
  *)
    stop "$ISSUE" '' "The triage step gave no answer.$cost"
    exit 1
    ;;
esac
