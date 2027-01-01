#!/usr/bin/env bash
# Fails at once, and says what to add, when a job is missing something it needs.
# Usage: bash setup.sh [model] [app]. The secrets themselves never reach this script, only whether they are there.
set -euo pipefail
missing=
for part in "$@"; do
  case $part in
    model) [ "${HAS_MODEL_KEY:-}" = true ] || missing="$missing the CLAUDE_CODE_OAUTH_TOKEN secret," ;;
    app)
      [ "${HAS_APP_KEY:-}" = true ] || missing="$missing the FACTORY_APP_PRIVATE_KEY secret,"
      [ -n "${APP_ID:-}" ] || missing="$missing the FACTORY_APP_ID variable,"
      ;;
  esac
done
[ -n "${FACTORY_APP_SLUG:-}" ] || missing="$missing the FACTORY_APP_SLUG variable,"
if [ -n "$missing" ]; then
  echo "::error::The factory isn't set up. Add${missing%,}. README.md says how."
  exit 1
fi
