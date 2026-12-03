# Dev container

A ready-made dev environment with Python 3, ESLint 8 (for the ES5 lint) and
headless Chromium (for the check tools). The game itself needs none of this:
it is plain static files.

## Open it in PyCharm

Open `.devcontainer/devcontainer.json` and click the container icon in the
gutter, then **Create Dev Container and Mount Sources**. Or use
**File > Remote Development > Dev Containers** and point it at this repo.
Docker must be running on the host.

## Inside the container

```sh
# Every check the CI runs: ES5 lint, unit tests, character check (run before committing)
tools/run-tests.sh

# ES5 lint only
eslint --no-eslintrc -c tools/eslint-es5.json "src/**/*.js"

# Serve the game (port 8000 is published on the host)
python3 -m http.server 8000 --bind 0.0.0.0
# then http://localhost:8000 on the computer, http://<computer-ip>:8000 on the phone

# Headless checks (with the server running; --no-sandbox is needed in a container)
chromium --headless --no-sandbox --dump-dom "http://localhost:8000/tools/character-check.html"
chromium --headless --no-sandbox --screenshot=/tmp/strip.png --window-size=1200,400 \
  "http://localhost:8000/tools/scene-strip.html?scene=teeth&t=0,500,1000"

# Rewrite the default sounds
python3 tools/make-sounds.py
```

Real-device testing still goes through USB remote debugging (`chrome://inspect`)
from Chrome on the host.
