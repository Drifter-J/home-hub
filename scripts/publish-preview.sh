#!/bin/sh
# Publishes a folder as a Cloudflare preview behind a sign-in, and prints its address.
# Usage: sh scripts/publish-preview.sh <preview name> <folder to publish> <its wrangler.jsonc>
# Both paths are from the top of the project, and the folder is the one the config names.
# Cloudflare previews are public unless a sign-in is put in front. So a blank page goes up first, and the real files
# follow only once a stranger asking for that page is sent to the sign-in.
set -eu
name=$1
built=$2
config=$3
cd "$(dirname "$0")/.."
[ -f "$built/index.html" ] || { echo "No index.html in $built, so there is nothing to publish." >&2; exit 1; }
worker=$(sed -n 's/^ *"name": "\(.*\)",$/\1/p' "$config")
too_big=$(find "$built" -type f -size +26214400c)
[ -z "$too_big" ] || { printf 'Cloudflare takes files of up to 25 MiB. Too big:\n%s\n' "$too_big" >&2; exit 1; }

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
# The config names its folder from where it sits, so both keep their places in the work folder.
mkdir -p "$work/$(dirname "$config")" "$work/$built"
cp "$config" "$work/$config"
echo '<!doctype html><title>Nothing here yet</title>' >"$work/$built/index.html"

publish() {
  (cd "$work/$(dirname "$config")" && WRANGLER_HIDE_BANNER=true npx --yes wrangler@4.177.0 preview --name "$name" --json </dev/null) |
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
  echo "Not published: $url isn't behind a sign-in. Only a blank page is there." >&2
  echo "In Cloudflare, open the $worker Worker, then Access, and protect its previews." >&2
  exit 1
fi
cp -R "$built/." "$work/$built/"
publish
