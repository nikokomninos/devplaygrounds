#!/usr/bin/env bash
# Start the provisioned development stack and its separate execution VM.
set -euo pipefail

cd -- "$(dirname -- "$0")/.."
limactl=$(command -v limactl || true)
limactl=${limactl:-"$HOME/.local/opt/devplaygrounds-lima/bin/limactl"}

if [[ ! -x "$limactl" ]]; then
  echo '[dev] Error: Lima is required. Install it and provision worker/linux.yaml first.' >&2

  exit 1
fi

# Check the existing VM before starting containers; provisioning is a separate step.
vm_status=$("$limactl" list devplaygrounds-execution --format '{{.Status}}')

if [[ -z "$vm_status" ]]; then
  echo '[dev] Error: Provision the devplaygrounds-execution VM first. See docs/COMPILATION.md.' >&2

  exit 1
fi

echo '[dev] Starting database and backend...'
docker compose -f docker-compose.dev.yml up -d --wait db backend

echo '[dev] Applying migrations...'
docker compose -f docker-compose.dev.yml exec -T backend python manage.py migrate --noinput

echo '[dev] Starting frontend and execution reconciler...'
docker compose -f docker-compose.dev.yml up -d frontend execution-reconciler

if [[ "$vm_status" != Running ]]; then
  echo '[dev] Starting execution VM...'
  "$limactl" start --yes devplaygrounds-execution
fi

echo '[dev] Starting execution worker...'
"$limactl" shell devplaygrounds-execution sudo -n systemctl start playground-worker

echo '[dev] Development services started: http://localhost:3000'
