#!/usr/bin/env bash
set -euo pipefail

image=${1:-}
if [[ ! $image =~ ^ghcr\.io/[a-z0-9._/-]+@sha256:[a-f0-9]{64}$ ]]; then
  printf 'Expected a GHCR image pinned to a SHA-256 digest.\n' >&2
  exit 2
fi

cd /srv/jaden-blog
exec 9>.deploy.lock
flock 9

previous=''
if [[ -f .release ]]; then
  read -r previous < .release
fi

export JADEN_IMAGE="$image"
printf 'Deploying %s\n' "$JADEN_IMAGE"
docker compose pull cms
if docker compose up -d --wait --wait-timeout 90 cms &&
  printf '%s\n' "$JADEN_IMAGE" > .release.next && mv .release.next .release; then
  printf 'CMS is healthy.\n'
  exit 0
fi

rm -f -- .release.next
printf 'CMS deployment failed.\n' >&2
if [[ -n $previous ]]; then
  printf 'Restoring %s\n' "$previous" >&2
  JADEN_IMAGE="$previous" docker compose up -d --wait --wait-timeout 90 cms
else
  docker compose stop cms
fi
exit 1
