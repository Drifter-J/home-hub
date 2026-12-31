#!/usr/bin/env bash
# Reads what a model's run cost from the file the action leaves, as "12 turns, $0.34".
set -euo pipefail
cost=
if [ -s "${FILE:-}" ]; then
  cost=$(jq -r '[.[] | select(.type == "result")] | last
    | if . then "\(.num_turns // "?") turns, $\((.total_cost_usd // 0) * 100 | round / 100)" else "" end' "$FILE" || true)
fi
echo "cost=$cost" >>"$GITHUB_OUTPUT"
echo "${cost:-No cost was reported.}" >>"$GITHUB_STEP_SUMMARY"
