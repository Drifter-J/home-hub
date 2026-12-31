#!/usr/bin/env bash
# Run when a factory job failed or timed out: labels the issue and tells the owner.
# Needs ISSUE or BRANCH, and WHY.
. "$(dirname "$0")/lib.sh"
issue=${ISSUE:-}
if [ -z "$issue" ] && [[ ${BRANCH:-} =~ ^factory/issue-([1-9][0-9]*)$ ]]; then
  issue=${BASH_REMATCH[1]}
fi
number "$issue"
pr=$(pull_request "factory/issue-$issue" | jq -r '.number // empty')
stop "$issue" "$pr" "${WHY:-A step failed.}"
