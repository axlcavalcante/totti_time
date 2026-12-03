# Dev container for working on totti_time (PyCharm / any Dev Containers client).
# Not the deploy image: that one is ../Dockerfile (nginx, clones from GitHub).
#   - Python 3: tools/make-sounds.py and `python3 -m http.server`
#   - ESLint 8: the ES5 lint (`--no-eslintrc` was removed in ESLint 9)
#   - Chromium: headless runs of tools/character-check.html and scene-strip.html
FROM mcr.microsoft.com/devcontainers/python:3-bookworm

RUN apt-get update \
 && apt-get install -y --no-install-recommends nodejs npm chromium fonts-dejavu-core \
 && rm -rf /var/lib/apt/lists/* \
 && npm install -g eslint@8 \
 && npm cache clean --force

ENV CHROME_BIN=/usr/bin/chromium
