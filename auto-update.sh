#!/usr/bin/env bash
set -euo pipefail

cd /home/flofgi/nihongo-n4-pwa
git fetch origin main

LOCAL_HASH=$(git rev-parse HEAD)
REMOTE_HASH=$(git rev-parse origin/main)

if [ "$LOCAL_HASH" != "$REMOTE_HASH" ]; then
  echo "[$(date -Iseconds)] Mise à jour $LOCAL_HASH -> $REMOTE_HASH"
  git pull --ff-only origin main
  docker build -t nihongo-n4-pwa_nihongo-app:latest .
  docker rm -f nihongo-n4-pwa || true
  docker run -d \
    --name nihongo-n4-pwa \
    --restart unless-stopped \
    -p 3000:3000 \
    -v "/home/flofgi/nihongo-n4-pwa/data:/data" \
    nihongo-n4-pwa_nihongo-app:latest
  docker image prune -f
fi