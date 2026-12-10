cat <<'EOF' > ~/nihongo-pwa/auto-update.sh
#!/usr/bin/env bash
set -euo pipefail

cd /home/flofgi/nihongo-pwa
git fetch origin main

LOCAL_HASH=$(git rev-parse HEAD)
REMOTE_HASH=$(git rev-parse origin/main)

if [ "$LOCAL_HASH" != "$REMOTE_HASH" ]; then
  echo "[$(date -Iseconds)] Mise à jour $LOCAL_HASH -> $REMOTE_HASH"
  git pull --ff-only origin main
  docker-compose up -d --build
  docker image prune -f
fi
EOF
chmod +x ~/nihongo-pwa/auto-update.sh