"""Verifies public-version initialization against the previous database schema."""

from django.db import connection
from django.db.migrations.executor import MigrationExecutor
from django.test import TransactionTestCase


class PublicVersionMigrationTests(TransactionTestCase):
    previous = ("api", "0007_playground_playground_title_search_and_more")
    current = ("api", "0008_playground_public_version")

    def test_existing_published_playgrounds_start_at_one_without_changing_revisions(self):
        executor = MigrationExecutor(connection)
        executor.migrate([self.previous])

        try:
            apps = executor.loader.project_state([self.previous]).apps
            author = apps.get_model("api", "User").objects.create(clerk_user_id="migration-author")
            playgrounds = apps.get_model("api", "Playground").objects
            published = playgrounds.create(author=author, status="PUBLISHED", version=12)
            draft = playgrounds.create(author=author, version=8)
            executor = MigrationExecutor(connection)
            executor.migrate([self.current])
            apps = executor.loader.project_state([self.current]).apps
            playgrounds = apps.get_model("api", "Playground").objects

            self.assertEqual(playgrounds.get(pk=published.pk).public_version, 1)
            self.assertEqual(playgrounds.get(pk=published.pk).version, 12)
            self.assertIsNone(playgrounds.get(pk=draft.pk).public_version)
            self.assertEqual(playgrounds.get(pk=draft.pk).version, 8)
        finally:
            # Restore the current schema even if an assertion or migration fails.
            executor = MigrationExecutor(connection)
            executor.migrate(executor.loader.graph.leaf_nodes())
