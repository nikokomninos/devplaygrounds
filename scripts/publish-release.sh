#!/usr/bin/env bash
# Publish matching application images, then promote their complete release bundle.
set -euo pipefail
cd -- "$(dirname -- "$0")/.."

: "${GITHUB_SHA:?}"
: "${GITHUB_REPOSITORY:?}"
: "${GITHUB_TOKEN:?}"
: "${GITHUB_ACTOR:?}"
: "${NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY:?}"
: "${PUBLIC_ORIGIN:?}"

if [[ $NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY != pk_live_* ]]; then
  echo 'The release requires a production Clerk publishable key.' >&2
  exit 1
fi
test -f dist/release/bin/playground-compile
test -f dist/release/bin/playground-terminal
test -f dist/release/bin/nsjail

registry="ghcr.io/$(printf '%s' "$GITHUB_REPOSITORY" | tr '[:upper:]' '[:lower:]')"
printf '%s' "$GITHUB_TOKEN" | docker login ghcr.io -u "$GITHUB_ACTOR" --password-stdin

for component in client server; do
  arguments=(--platform linux/amd64 --target production
    --label "org.opencontainers.image.source=https://github.com/$GITHUB_REPOSITORY"
    --label "org.opencontainers.image.revision=$GITHUB_SHA")

  if [[ $component == client ]]; then
    arguments+=(--build-arg PUBLIC_ORIGIN --build-arg NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY --build-arg API_URL=http://127.0.0.1:8080)
  fi

  docker build "${arguments[@]}" -t "$registry-$component:$GITHUB_SHA" "./$component"
  docker push "$registry-$component:$GITHUB_SHA"
done

export RELEASE_REGISTRY="$registry"
python3 - <<'PY'
import json
import os
from pathlib import Path
import subprocess

registry = os.environ['RELEASE_REGISTRY']
commit = os.environ['GITHUB_SHA']
manifest = {'commit': commit}

for component in ('client', 'server'):
    image = json.loads(subprocess.check_output([
        'docker', 'image', 'inspect', f'{registry}-{component}:{commit}',
    ]))[0]
    manifest[component] = next(
        digest for digest in image['RepoDigests']
        if digest.startswith(f'{registry}-{component}@sha256:')
    )

Path('dist/release/manifest.json').write_text(json.dumps(manifest) + '\n')
PY

docker build --platform linux/amd64 -f .github/release.Dockerfile \
  --build-arg "COMMIT=$GITHUB_SHA" \
  --label "org.opencontainers.image.source=https://github.com/$GITHUB_REPOSITORY" \
  -t "$registry-release:$GITHUB_SHA" -t "$registry-release:production" .
docker push "$registry-release:$GITHUB_SHA"

# A slow older run must never replace the release from a newer main commit.
head=$(git ls-remote origin refs/heads/main | cut -f1)

if [[ $head != "$GITHUB_SHA" ]]; then
  echo 'A newer main commit exists; leaving the production release pointer alone.'
  exit 0
fi

docker push "$registry-release:production"
