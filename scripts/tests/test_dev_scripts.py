"""Verify orchestration without starting or stopping real development services."""

import os
from pathlib import Path
import subprocess
import tempfile
import unittest


ROOT = Path(__file__).resolve().parents[2]


class DevScriptsTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.directory = Path(directory.name)
        self.log = self.directory / "calls"
        self.environment = {
            **os.environ,
            "PATH": f"{self.directory}:{os.environ['PATH']}",
            "DEV_TEST_LOG": str(self.log),
            "DEV_TEST_VM_STATUS": "Stopped",
        }

        for name in ("docker", "limactl"):
            command = self.directory / name
            command.write_text('''#!/bin/bash
name=${0##*/}
printf '%s %s\n' "$name" "$*" >> "$DEV_TEST_LOG"
if [[ "$name" == limactl && "$1" == list ]]; then
  printf '%s\n' "$DEV_TEST_VM_STATUS"
fi
if [[ -n "${DEV_TEST_FAIL:-}" && "$*" == *"$DEV_TEST_FAIL"* ]]; then
  exit 1
fi
''')
            command.chmod(0o755)

    def run_script(self, name):
        result = subprocess.run(
            ["bash", str(ROOT / "scripts" / name)],
            cwd=self.directory,
            env=self.environment,
            capture_output=True,
            text=True,
        )

        return result, self.log.read_text().splitlines()

    def test_start_waits_and_migrates_before_starting_worker(self):
        result, calls = self.run_script("dev-up.sh")

        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(calls[1:], [
            "docker compose -f docker-compose.dev.yml up -d --wait db backend",
            "docker compose -f docker-compose.dev.yml exec -T backend python manage.py migrate --noinput",
            "docker compose -f docker-compose.dev.yml up -d frontend execution-reconciler",
            "limactl start --yes devplaygrounds-execution",
            "limactl shell devplaygrounds-execution sudo -n systemctl start playground-worker",
        ])

    def test_start_reuses_running_vm(self):
        self.environment["DEV_TEST_VM_STATUS"] = "Running"
        result, calls = self.run_script("dev-up.sh")

        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertFalse(any(call.startswith("limactl start") for call in calls))

    def test_failed_migration_does_not_start_worker(self):
        self.environment["DEV_TEST_FAIL"] = "manage.py migrate"
        result, calls = self.run_script("dev-up.sh")

        self.assertNotEqual(result.returncode, 0)
        self.assertFalse(any(call.startswith("limactl shell") for call in calls))

    def test_missing_vm_fails_before_starting_containers(self):
        self.environment["DEV_TEST_VM_STATUS"] = ""
        result, calls = self.run_script("dev-up.sh")

        self.assertNotEqual(result.returncode, 0)
        self.assertEqual(len(calls), 1)

    def test_shutdown_attempts_compose_even_if_vm_stop_fails(self):
        self.environment.update(DEV_TEST_VM_STATUS="Running", DEV_TEST_FAIL="stop devplaygrounds-execution")
        result, calls = self.run_script("dev-down.sh")

        self.assertNotEqual(result.returncode, 0)
        self.assertEqual(calls[-1], "docker compose -f docker-compose.dev.yml down")

    def test_shutdown_skips_stopped_vm_and_preserves_volumes(self):
        result, calls = self.run_script("dev-down.sh")

        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(len(calls), 2)
        self.assertEqual(calls[-1], "docker compose -f docker-compose.dev.yml down")


if __name__ == "__main__":
    unittest.main()
