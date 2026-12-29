#!/bin/sh
# Builds, serves on this Mac only, runs both browser tests side by side, and always stops the server.
cd "$(dirname "$0")/../.." || exit 1
export SC="$(mktemp -d)" PORT=4179
# Built to keep everything in the test browser, so tests never touch the real database.
# It goes in its own folder, so a wall server that is already running keeps showing the real app.
npx tsc -b || exit 1
VITE_LOCAL_ONLY=1 npx vite build --outDir dist-test 2>&1 | grep -iE "error|built" || exit 1
npx vite preview --outDir dist-test --bypass-lock --host 127.0.0.1 --port $PORT --strictPort > "$SC/server.log" 2>&1 & SERVER=$!
# Also stops the test browsers, in case a test crashed and left one behind.
trap 'pkill -P $SERVER 2>/dev/null; kill $SERVER 2>/dev/null; pkill -f "remote-debugging-port=939[23]" 2>/dev/null' EXIT
pkill -f "remote-debugging-port=939[23]" 2>/dev/null
for i in 1 2 3 4 5 6 7 8 9 10; do curl -s -o /dev/null "http://127.0.0.1:$PORT/" && break; sleep .3; done
node tests/browser/phone-and-wall.mjs > "$SC/phone.txt" 2>&1 & A=$!
node tests/browser/wall-times.mjs > "$SC/wall.txt" 2>&1 & B=$!
wait $A; PHONE=$?; wait $B; WALL=$?
cat "$SC/phone.txt" "$SC/wall.txt"
echo "Screenshots: $SC"
# A crash counts as a failure too, not only a line that says FAIL.
! grep -q "^FAIL\|^STOPPED" "$SC/phone.txt" "$SC/wall.txt" && [ $PHONE -eq 0 ] && [ $WALL -eq 0 ]
