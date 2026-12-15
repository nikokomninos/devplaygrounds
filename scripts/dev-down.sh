#!/usr/bin/env bash
# Stop development services without deleting database volumes or the VM disk.
set -euo pipefail

cd -- "$(dirname -- "$0")/.."
limactl=$(command -v limactl || true)
limactl=${limactl:-"$HOME/.local/opt/devplaygrounds-lima/bin/limactl"}
status=0

# Still attempt Compose shutdown if Lima is unavailable or cannot stop the VM.
if [[ -x "$limactl" ]]; then
  vm_status=$("$limactl" list devplaygrounds-execution --format '{{.Status}}') || status=1

  if [[ -n "$vm_status" && "$vm_status" != Stopped ]]; then
    echo '[dev] Stopping execution VM...'
    "$limactl" stop devplaygrounds-execution || status=1
  fi
else
  echo '[dev] Error: Lima was not found. The execution VM could not be stopped.' >&2

  status=1
fi

echo '[dev] Stopping development containers...'
docker compose -f docker-compose.dev.yml down || status=1

exit "$status"
