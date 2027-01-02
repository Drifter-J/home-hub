#!/usr/bin/env bash
# Works out the next step for a factory pull request from what GitHub says about it now, not from the event that
# started this run. So a late, repeated or hand-started run does the right thing. Runs no model.
# Needs BRANCH and EVENT, EVENT_SHA when an event names a commit, and REVIEWER when it is a review.
. "$(dirname "$0")/lib.sh"
[[ ${BRANCH:-} =~ ^factory/issue-([1-9][0-9]*)$ ]] || die "Not a factory branch."
issue=${BASH_REMATCH[1]}
out issue "$issue"

next() {
  out step "$1"
  say "Next for #$issue: $1. $2"
  exit 0
}

# The repository is public, so anyone can approve. Only a person with write access counts.
if [ "$EVENT" = pull_request_review ] && ! can_run "${REVIEWER:?}"; then
  next none "$REVIEWER doesn't have write access."
fi

pr_json=$(pull_request "$BRANCH")
[ -n "$pr_json" ] || next none "It has no open pull request from the factory."
pr=$(jq -r .number <<<"$pr_json")
sha=$(jq -r .head.sha <<<"$pr_json")
out pr "$pr"
out sha "$sha"

names=$(labels "$issue")
has "$names" factory || next none "The issue no longer has the factory label."
has "$names" needs-human && next none "It is waiting for the owner."
if [ -n "${EVENT_SHA:-}" ] && [ "$EVENT_SHA" != "$sha" ]; then
  next none "This run is about an older commit."
fi

# A person's words come before anything else, CI's answer included: the builder gets them, with whatever else is wrong.
if unheard "$issue" "$pr"; then
  start_round "$issue" "$pr" "a person commented on it" || next none "Out of goes."
  next fix "A person commented."
fi

# Another pull request got to the same lines first. CI doesn't run on one that clashes, so this comes before its checks.
if clashes "$pr"; then
  start_round "$issue" "$pr" "it clashes with what is on main now" || next none "Out of goes."
  next fix "It clashes with main."
fi

checks=$(checks_state "$sha")
case $checks in
  wait)
    # A sweep that finds nothing running and nothing finished has found a pull request that CI never looked at.
    if [ "$EVENT" = workflow_dispatch ]; then
      running=$(gh api "repos/$REPO/actions/runs?head_sha=$sha&per_page=100" --jq '[.workflow_runs[] | select(.status != "completed")] | length')
      # CI can take a moment to start after a push, and a comment can start this run at any time.
      if [ "$running" -eq 0 ] && jq -e '(.updated_at | fromdate) < (now - 900)' <<<"$pr_json" >/dev/null; then
        stop "$issue" "$pr" "CI hasn't finished its checks on ${sha:0:7}, and none of them is running."
        next none "CI never finished."
      fi
    fi
    next wait "CI is still running."
    ;;
  pass)
    case $(review_state "$sha") in
      success) next merge "CI and the review have passed." ;;
      none) next review "CI has passed." ;;
      *)
        start_round "$issue" "$pr" "the review asked for changes" || next none "Out of goes."
        next fix "The review asked for changes."
        ;;
    esac
    ;;
esac

failed=${checks#fail }
out failed "$failed"
if [ "$failed" = Looks ]; then
  if [ "$(rounds "$issue" "$pr" pictures)" -lt "$MAX_PICTURE_ROUNDS" ]; then
    next pictures "Only Looks failed."
  fi
  stop "$issue" "$pr" "Looks still fails after CI's new pictures were taken $MAX_PICTURE_ROUNDS times, so they differ from run to run."
  next none "Out of goes."
fi
# Looks failed with something else. The pictures go in first, once, so that they are in the description while the rest
# is put right. CI then runs again, and a check that only failed by chance has passed without costing a go.
if [[ ,$failed, == *,Looks,* ]] && [ "$(rounds "$issue" "$pr" pictures)" -eq 0 ]; then
  next pictures "CI failed: $failed. The pictures go first."
fi
start_round "$issue" "$pr" "CI failed: $failed" || next none "Out of goes."
next fix "CI failed: $failed."
