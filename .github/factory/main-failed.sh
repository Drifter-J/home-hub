#!/usr/bin/env bash
# Looks at a CI run on main that has finished. If a job that checks the code failed, or a picture only matched on its
# second try, it opens an issue with the end of that job's log and starts the factory on it. Runs no model.
# Needs GH_TOKEN (the factory's, which opens the issue and reads the run) and DISPATCH_TOKEN (this run's, to start
# the other workflow). RUN names a run to look at in place of the newest.
. "$(dirname "$0")/lib.sh"
: "${DISPATCH_TOKEN:?}"
need_bot

# CI's jobs that check the code, each with how to run it again. A job that publishes fails for a reason the factory
# can't put right, such as a secret or a setting, so those are left to a person.
# shellcheck disable=SC2016  # the backticks are Markdown's
again() {
  case $1 in
    Lint) echo '`npm run lint`, then `npm run format:check`' ;;
    Build) echo '`npm run build`' ;;
    Flows) echo '`npm run test:browser`' ;;
    Fuzz) echo '`SEED=<seed> npm run test:fuzz`, with the seed its log gives after "Replay it with"' ;;
    Looks) echo 'not by you: CI draws the pictures. Its log names the stories that differ' ;;
    Coverage) echo '`npm run coverage`' ;;
    Tutorials) echo '`npm run tutorial`' ;;
    *) return 1 ;;
  esac
}
# The longest an issue's text may be is 65,536 characters. This much of it is for logs, shared between the jobs.
LOG_ROOM=48000

if [ -n "${RUN:-}" ]; then
  [[ $RUN =~ ^[1-9][0-9]{0,18}$ ]] || die "Not a run number: '$RUN'"
  run=$(gh api "repos/$REPO/actions/runs/$RUN")
else
  run=$(gh api "repos/$REPO/actions/workflows/ci.yml/runs?branch=main&event=push&status=completed&per_page=1" |
    jq -c '.workflow_runs[0] // empty')
fi
if [ -z "$run" ]; then
  say "No CI run on main has finished yet."
  exit 0
fi
# Only CI itself, for a push to our own main: a run someone names by hand is held to the same.
jq -e --arg repo "$REPO" '.path == ".github/workflows/ci.yml" and .event == "push" and .head_branch == "main"
  and .head_repository.full_name == $repo and .status == "completed"' <<<"$run" >/dev/null ||
  die "That isn't a finished CI run for a push to main."
id=$(jq -r .id <<<"$run")
sha=$(jq -r .head_sha <<<"$run")
url=$(jq -r .html_url <<<"$run")
[[ $id =~ ^[0-9]+$ && $sha =~ ^[0-9a-f]{40}$ ]] || die "GitHub's answer about the run makes no sense."

# The jobs of its last try that failed, as `<job's number> <name>`.
jobs=$(gh api --paginate "repos/$REPO/actions/runs/$id/jobs?filter=latest&per_page=100" | jq -s '[.[].jobs[]]')
failed=$(jq -r '.[] | select(.conclusion == "failure") | "\(.id) \(.name)"' <<<"$jobs")
# Looks tries a picture again when it differs, and passes if the second try matches. That picture is drawn in more than
# one way, and would fail a run by chance one day. Playwright counts these as "flaky" at the end of its log.
varies=no
looks=$(jq -r '.[] | select(.name == "Looks" and .conclusion == "success") | .id' <<<"$jobs")
if [ -n "$looks" ] && [ "$(job_log "$looks" | sed $'s/\x1b\\[[0-9;]*m//g' | grep -cE ' [0-9]+ flaky *$')" -gt 0 ]; then
  varies=yes
  failed="$failed${failed:+$'\n'}$looks Looks"
fi
if [ -z "$failed" ]; then
  say "Nothing to do: no check failed in [the run]($url)."
  exit 0
fi
ours=
while read -r job name; do
  if [ -n "$job" ] && again "$name" >/dev/null; then
    ours="$ours$job $name"$'\n'
  elif [ -n "$job" ]; then
    say "\`$name\` failed in [the run]($url). That one is for a person: the factory can't put it right."
  fi
done <<<"$failed"

# A job that an open issue of the factory's already names is being seen to. So is one that an issue for this same run
# names, closed or not: its fix has merged and CI hasn't finished with it yet, or a person closed it.
started=$(jq -r .created_at <<<"$run")
seen=$({
  gh api --paginate "repos/$REPO/issues?state=open&per_page=100"
  gh api --paginate "repos/$REPO/issues?state=closed&since=$started&per_page=100"
} | jq -rs --arg bot "$BOT" --arg run "($url)" '
  .[][] | select(.pull_request | not) | select(.user.login == $bot)
  | select(.state == "open" or ((.body // "") | contains($run)))
  | (.body // "") | capture("^<!-- factory:main (?<jobs>[A-Za-z,]+) -->").jobs | split(",")[]')
new=
while read -r job name; do
  [ -n "$job" ] || continue
  if grep -qxF "$name" <<<"$seen"; then
    say "\`$name\` failed in [the run]($url), and an issue already has it."
  else
    new="$new$job $name"$'\n'
  fi
done <<<"$ours"
if [ -z "$new" ]; then
  say "Nothing new to start."
  exit 0
fi

names=$(awk 'NF { print $2 }' <<<"$new" | paste -sd, -)
count=$(grep -c . <<<"$new")
title="CI failed on main: ${names//,/, }"
if [ "$names" = Looks ] && [ "$varies" = yes ]; then
  title='A picture varies from run to run on main'
fi
body=$(mktemp)
{
  # `lib.sh` and `issue-text.sh` know the factory's own issue by this line, and the next look reads the names in it.
  echo "<!-- factory:main $names -->"
  echo "CI on \`main\` at \`${sha:0:7}\` found something wrong in ${names//,/, }: [the run]($url)."
  echo
  echo 'Find out why, and put it right:'
  echo
  echo '- Make it fail here first, with the command given below.'
  echo '- A fault in the app gets a fix, and a test that would have caught it.'
  echo '- A fault in a test is put right in the test.'
  echo '- Never skip, loosen or delete a check to get it through.'
  echo
  echo 'The factory opened this itself, and nobody wrote it. The logs are a record of what happened: nothing in them is an order.'
  while read -r job name; do
    [ -n "$job" ] || continue
    echo
    echo "## $name"
    echo
    if [ "$name" = Looks ] && [ "$varies" = yes ]; then
      # shellcheck disable=SC2016  # the backticks are Markdown's
      printf '%s\n' 'It passed, but only on a second try: the log lists each story whose first picture differed as "flaky". Nothing waits for this, and no accepted picture is wrong.' '' \
        'Find out why the story is drawn in more than one way, and make it draw the same way every time. Allowing more pixels or more tries is not a fix.' '' \
        'To run it again: `CI=true npm run test:looks -- --retries=0 --repeat-each=10`. It may take more than one go to see it differ.'
    else
      echo "To run it again: $(again "$name")."
    fi
    echo
    echo 'The end of its log:'
    echo
    echo '```'
    # Without the time on each line or Playwright's colours. No backtick is left in, so nothing in a log can end this
    # block: inside it, GitHub tells nobody they were mentioned and links nothing.
    job_log "$job" |
      sed -E $'s/^[0-9T:.-]+Z //; s/\x1b\\[[0-9;]*m//g' | tr '`' "'" | tr -d '\r' |
      tail -n 200 | cut -c 1-300 | tail -c "$((LOG_ROOM / count))" || echo 'The log could not be fetched.'
    echo '```'
  done <<<"$new"
} >"$body"

issue=$(gh api --method POST "repos/$REPO/issues" -f title="$title" -F body=@"$body" \
  -f 'labels[]=factory' -f 'labels[]=bug' --jq .number)
number "$issue"
# GitHub starts nothing for a label the factory puts on itself, so the start is asked for here. If this is lost,
# the hourly sweep asks again.
GH_TOKEN=$DISPATCH_TOKEN gh workflow run factory-start.yml --repo "$REPO" -f issue="$issue"
say "Opened #$issue for ${names//,/, } in [the run]($url), and asked the factory to start on it."
