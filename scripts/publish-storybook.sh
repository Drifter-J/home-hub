#!/bin/sh
# Publishes a built Storybook as a Cloudflare preview, and prints its address.
# Usage: sh scripts/publish-storybook.sh <preview name> <folder with the built Storybook>
# Cloudflare previews are public unless a sign-in is put in front. So a blank page goes up first, and Storybook
# follows only once a stranger asking for that page is sent to the sign-in.
set -eu
name=$1
built=$2
cd "$(dirname "$0")/.."
[ -f "$built/index.html" ] || { echo "No built Storybook in $built." >&2; exit 1; }

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
# The config names its folder from where it sits, so a copy of both goes in the work folder.
mkdir -p "$work/config" "$work/dist-storybook"
cp .storybook/wrangler.jsonc "$work/config/"
echo '<!doctype html><title>Nothing here yet</title>' >"$work/dist-storybook/index.html"

publish() {
  (cd "$work/config" && WRANGLER_HIDE_BANNER=true npx --yes wrangler@4.177.0 preview --name "$name" --json </dev/null) |
    jq -er '.preview.urls[0]'
}

# A new address can take a moment to answer, so anything but a clear answer is asked again.
behind_sign_in() {
  tries=0
  while [ "$tries" -lt 12 ]; do
    answer=$(curl -s -o /dev/null -m 10 -w '%{http_code} %{redirect_url}' "$1" || true)
    case $answer in
      30?\ https://*.cloudflareaccess.com/*) return 0 ;;
      200\ *) return 1 ;;
    esac
    tries=$((tries + 1))
    sleep 5
  done
  return 1
}

url=$(publish)
if ! behind_sign_in "$url"; then
  echo "Storybook was not published: $url isn't behind a sign-in. Only a blank page is there." >&2
  echo "In Cloudflare, open the home-hub-storybook Worker, then Access, and protect its previews." >&2
  exit 1
fi
cp -R "$built/." "$work/dist-storybook/"
publish
