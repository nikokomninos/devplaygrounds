#!/usr/bin/env bash
# Start the provisioned development stack and its separate execution VM.
set -euo pipefail

cd -- "$(dirname -- "$0")/.."
limactl=$(command -v limactl || true)
limactl=${limactl:-"$HOME/.local/opt/devplaygrounds-lima/bin/limactl"}

if [[ ! -x "$limactl" ]]; then
  echo 'Lima is required. Install it and provision worker/linux.yaml first.' >&2

  exit 1
fi

# Check the existing VM before starting containers; provisioning is a separate step.
vm_status=$("$limactl" list devplaygrounds-execution --format '{{.Status}}')

if [[ -z "$vm_status" ]]; then
  echo 'Provision the devplaygrounds-execution VM first; see worker/COMPILATION.md.' >&2

  exit 1
fi

docker compose -f docker-compose.dev.yml up -d --wait db backend
docker compose -f docker-compose.dev.yml exec -T backend python manage.py migrate --noinput
docker compose -f docker-compose.dev.yml up -d frontend execution-reconciler

if [[ "$vm_status" != Running ]]; then
  "$limactl" start --yes devplaygrounds-execution
fi

"$limactl" shell devplaygrounds-execution sudo -n systemctl start playground-worker

echo 'Development services started: http://localhost:3000'
