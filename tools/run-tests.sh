#!/usr/bin/env bash
# Runs every check the CI runs (.github/workflows/tests.yml), locally or in CI:
#   1. ES5 lint: syntax + APIs that don't exist on Chrome 30 (tools/eslint-es5.json)
#   2. tools/tests.html: unit tests + boot smoke test, in headless Chrome
#   3. tools/character-check.html: every hero on every screen, in headless Chrome
# Usage: tools/run-tests.sh   (from anywhere; serves the repo on $PORT, default 8765)
# Needs: eslint 8 (npm install -g eslint@8), python3, chromium or google-chrome.
set -u
cd "$(dirname "$0")/.."
PORT="${PORT:-8765}"
CHROME="${CHROME_BIN:-$(command -v chromium || command -v chromium-browser || command -v google-chrome || true)}"
status=0

echo "== ES5 lint"
if eslint --no-eslintrc -c tools/eslint-es5.json "src/**/*.js"; then echo "lint OK"; else status=1; fi

if [ -z "$CHROME" ]; then echo "no Chrome/Chromium found (set CHROME_BIN)"; exit 1; fi

python3 -m http.server "$PORT" --bind 127.0.0.1 >/dev/null 2>&1 &
server=$!
trap 'kill $server 2>/dev/null' EXIT
for _ in $(seq 1 50); do
  curl -s -o /dev/null "http://127.0.0.1:$PORT/index.html" && break
  sleep 0.2
done

# Prints the page's <pre id="out"> report; passes when it ends with "ALL n PASS".
run_page() {
  local name="$1" url="http://127.0.0.1:$PORT/$1" dom report
  echo
  echo "== $name"
  dom="$(timeout 180 "$CHROME" --headless --no-sandbox --disable-gpu --disable-dev-shm-usage \
    --virtual-time-budget=60000 --dump-dom "$url" 2>/dev/null)"
  report="$(printf '%s' "$dom" | python3 -c '
import sys, re, html
m = re.search(r"<pre id=\"out\">(.*?)</pre>", sys.stdin.read(), re.S)
print(html.unescape(m.group(1)) if m else "no report (page did not run)")')"
  printf '%s\n' "$report" | grep -vE '^[[:space:]]*PASS' || true
  if printf '%s\n' "$report" | grep -qE '^ALL [0-9]+ PASS$'; then return 0; fi
  echo "-> $name FAILED"
  return 1
}

run_page tools/tests.html || status=1
run_page tools/character-check.html || status=1

echo
if [ "$status" -eq 0 ]; then echo "ALL CHECKS PASSED"; else echo "SOME CHECKS FAILED"; fi
exit "$status"
