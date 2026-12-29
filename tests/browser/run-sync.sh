#!/bin/sh
# Builds the real (online) app into its own folder, serves it on this Mac only, and runs the sync test.
cd "$(dirname "$0")/../.." || exit 1
export PORT=4183
npx tsc -b || exit 1
npx vite build --outDir dist-test-sync 2>&1 | grep -iE "error|built" || exit 1
npx vite preview --outDir dist-test-sync --bypass-lock --host 127.0.0.1 --port $PORT --strictPort > /dev/null 2>&1 & SERVER=$!
# Also stops the test browsers, in case a test crashed and left one behind.
trap 'pkill -P $SERVER 2>/dev/null; kill $SERVER 2>/dev/null; pkill -f "remote-debugging-port=940[12]" 2>/dev/null' EXIT
pkill -f "remote-debugging-port=940[12]" 2>/dev/null
for i in 1 2 3 4 5 6 7 8 9 10; do curl -s -o /dev/null "http://127.0.0.1:$PORT/" && break; sleep .3; done
node tests/browser/sync.mjs
