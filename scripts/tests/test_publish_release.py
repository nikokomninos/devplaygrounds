"""Check release promotion without publishing containers or using real credentials."""

import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest


ROOT = Path(__file__).resolve().parents[2]
COMMIT = 'c' * 40


class PublishReleaseTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.directory = Path(directory.name)
        (self.directory / 'scripts').mkdir()
        shutil.copy(ROOT / 'scripts/publish-release.sh', self.directory / 'scripts')
        binaries = self.directory / 'dist/release/bin'
        binaries.mkdir(parents=True)

        for name in ('playground-compile', 'playground-terminal', 'nsjail'):
            (binaries / name).touch()

        commands = self.directory / 'commands'
        commands.mkdir()
        self.log = self.directory / 'calls.jsonl'
        self.environment = {
            **os.environ,
            'PATH': f'{commands}:{os.environ["PATH"]}',
            'RELEASE_TEST_LOG': str(self.log),
            'RELEASE_TEST_HEAD': COMMIT,
            'GITHUB_SHA': COMMIT,
            'GITHUB_REPOSITORY': 'Owner/Playground',
            'GITHUB_ACTOR': 'owner',
            'GITHUB_TOKEN': 'fixture-only',
            'NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY': 'pk_live_fixture',
            'PUBLIC_ORIGIN': 'https://example.com',
        }
        docker = commands / 'docker'
        docker.write_text('''#!/usr/bin/env python3
import json, os, sys
arguments = sys.argv[1:]
with open(os.environ['RELEASE_TEST_LOG'], 'a') as stream:
    stream.write(json.dumps(arguments) + '\\n')
if arguments[0] == 'login':
    sys.stdin.read()
if arguments[:2] == ['image', 'inspect']:
    name = arguments[2].split(':')[0]
    digest = ('a' if name.endswith('-client') else 'b') * 64
    print(json.dumps([{'RepoDigests': [name + '@sha256:' + digest]}]))
if arguments[0] == 'push' and os.environ.get('RELEASE_TEST_FAIL_SERVER') and '-server:' in arguments[1]:
    sys.exit(1)
''')
        docker.chmod(0o755)
        git = commands / 'git'
        git.write_text('''#!/bin/sh
printf '%s\\trefs/heads/main\\n' "$RELEASE_TEST_HEAD"
''')
        git.chmod(0o755)

    def publish(self):
        result = subprocess.run(
            ['bash', str(self.directory / 'scripts/publish-release.sh')],
            env=self.environment,
            capture_output=True,
            text=True,
        )
        calls = [json.loads(line) for line in self.log.read_text().splitlines()] if self.log.exists() else []

        return result, calls

    def test_complete_release_is_promoted_last_with_matching_digests(self):
        result, calls = self.publish()

        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(calls[-1], ['push', 'ghcr.io/owner/playground-release:production'])
        manifest = json.loads((self.directory / 'dist/release/manifest.json').read_text())
        self.assertEqual(manifest, {
            'commit': COMMIT,
            'client': 'ghcr.io/owner/playground-client@sha256:' + 'a' * 64,
            'server': 'ghcr.io/owner/playground-server@sha256:' + 'b' * 64,
        })

    def test_client_build_receives_public_origin(self):
        result, calls = self.publish()

        self.assertEqual(result.returncode, 0, result.stderr)
        client_build = next(call for call in calls if call[0] == 'build' and call[-1] == './client')
        self.assertIn('PUBLIC_ORIGIN', client_build)

    def test_missing_origin_is_rejected_before_registry_login(self):
        self.environment.pop('PUBLIC_ORIGIN')
        result, calls = self.publish()

        self.assertNotEqual(result.returncode, 0)
        self.assertEqual(calls, [])

    def test_failed_image_push_does_not_promote_release(self):
        self.environment['RELEASE_TEST_FAIL_SERVER'] = '1'
        result, calls = self.publish()

        self.assertNotEqual(result.returncode, 0)
        self.assertFalse(any('ghcr.io/owner/playground-release:production' in call for call in calls))

    def test_stale_main_commit_does_not_promote_release(self):
        self.environment['RELEASE_TEST_HEAD'] = 'e' * 40
        result, calls = self.publish()

        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertNotEqual(calls[-1], ['push', 'ghcr.io/owner/playground-release:production'])

    def test_development_key_is_rejected_before_registry_login(self):
        self.environment['NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY'] = 'pk_test_fixture'
        result, calls = self.publish()

        self.assertNotEqual(result.returncode, 0)
        self.assertEqual(calls, [])


if __name__ == '__main__':
    unittest.main()
