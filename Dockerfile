# Serves the game with nginx from a fresh clone of the GitHub repo.
#   docker build -t totti-time .                                  # main
#   docker build --build-arg BRANCH=my-branch -t totti-time .     # another branch
#   docker run -d -p 8080:80 --name totti-time totti-time
# Then open http://localhost:8080 (or http://<computer-ip>:8080 on the phone).
FROM nginx:alpine

ARG REPO=https://github.com/axlcavalcante/totti_time.git
ARG BRANCH=main

RUN apk add --no-cache git \
 && rm -rf /usr/share/nginx/html/* \
 && git clone --depth 1 --branch "$BRANCH" "$REPO" /usr/share/nginx/html \
 && rm -rf /usr/share/nginx/html/.git \
 && apk del git

EXPOSE 80
