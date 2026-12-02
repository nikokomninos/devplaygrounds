"""Publication and public visibility contracts through the HTTP boundary."""

from rest_framework.test import APIClient
from django.test import TestCase

from api.models import User
from api.tests.test_playgrounds import draft_payload


class PublishingTests(TestCase):
    def setUp(self):
        self.author = User.objects.create(clerk_user_id="publisher", username="alice", display_name="Alice")
        self.client = APIClient()
        self.client.force_authenticate(self.author)
        self.public = APIClient()
        self.saved = self.client.post("/api/playgrounds", draft_payload(), format="json").json()
        self.path = f"/api/playgrounds/{self.saved['id']}"

    def transition(self, action, version):
        return self.client.post(f"{self.path}/{action}", {"version": version}, format="json")

    def test_publish_exposes_saved_content_and_profile_then_unpublish_conceals_it(self):
        self.assertEqual(self.public.get(self.path).status_code, 404)
        self.assertEqual(self.public.get("/api/users/alice/playgrounds").json()["items"], [])
        published = self.transition("publish", 1)

        self.assertEqual(published.status_code, 200)
        self.assertEqual(published.json()["status"], "PUBLISHED")
        self.assertEqual(published.json()["version"], 2)
        self.assertTrue(published.json()["published_at"])
        public = self.public.get(self.path)

        self.assertEqual(public.status_code, 200)
        self.assertEqual(public.json()["source"], self.saved["source"])
        self.assertEqual(public.json()["author"], {"username": "alice", "display_name": "Alice"})
        self.assertIn("no-store", public.headers["Cache-Control"])
        listing = self.public.get("/api/users/ALICE/playgrounds")

        self.assertEqual(listing.status_code, 200)
        self.assertEqual(listing.json()["totalElements"], 1)
        self.assertEqual(listing.json()["items"][0]["id"], self.saved["id"])
        self.assertIn("no-store", listing.headers["Cache-Control"])
        unpublished = self.transition("unpublish", 2)

        self.assertEqual(unpublished.status_code, 200)
        self.assertEqual(unpublished.json()["status"], "DRAFT")
        self.assertEqual(unpublished.json()["version"], 3)
        self.assertEqual(unpublished.json()["source"], self.saved["source"])
        self.assertEqual(self.public.get(self.path).status_code, 404)
        self.assertEqual(self.public.get("/api/users/alice/playgrounds").json()["items"], [])
        republished = self.transition("publish", 3)

        self.assertEqual(republished.status_code, 200)
        self.assertEqual(republished.json()["id"], self.saved["id"])
        self.assertGreater(republished.json()["published_at"], published.json()["published_at"])

    def test_required_publication_content_and_incomplete_live_saves_preserve_saved_content(self):
        for field in ("title", "description", "source", "markdown"):
            with self.subTest(field=field):
                payload = draft_payload(**{field: " \n\t"})
                draft = self.client.post("/api/playgrounds", payload, format="json").json()
                path = f"/api/playgrounds/{draft['id']}"
                rejected = self.client.post(path + "/publish", {"version": 1}, format="json")

                self.assertEqual(rejected.status_code, 400)
                self.assertIn(field, rejected.json()["errors"])
                self.assertEqual(self.client.get(f"/api/me/playgrounds/{draft['id']}").json(), draft)
                self.assertEqual(self.public.get(path).status_code, 404)

        published = self.transition("publish", 1).json()

        for field in ("title", "description", "source", "markdown"):
            payload = draft_payload(version=published["version"], **{field: " \n\t"})
            payload.pop("request_id")
            rejected = self.client.put(self.path, payload, format="json")

            self.assertEqual(rejected.status_code, 400)
            self.assertIn(field, rejected.json()["errors"])
            self.assertEqual(self.client.get(f"/api/me/playgrounds/{self.saved['id']}").json(), published)

        payload = draft_payload(version=2, title="Live correction")
        payload.pop("request_id")
        corrected = self.client.put(self.path, payload, format="json")

        self.assertEqual(corrected.status_code, 200)
        self.assertEqual(self.public.get(self.path).json()["title"], "Live correction")
        self.assertEqual(self.transition("unpublish", 3).status_code, 200)
        payload.update(version=4, markdown="")

        self.assertEqual(self.client.put(self.path, payload, format="json").status_code, 200)

    def test_missing_publication_fields_return_actionable_messages_together(self):
        draft = self.client.post(
            "/api/playgrounds",
            draft_payload(title=" ", description="", source="\t", markdown="\n"),
            format="json",
        ).json()
        response = self.client.post(
            f"/api/playgrounds/{draft['id']}/publish", {"version": 1}, format="json"
        )

        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json()["errors"], {
            "title": "Enter a title before publishing.",
            "description": "Enter a description before publishing.",
            "source": "Add source code before publishing.",
            "markdown": "Add documentation before publishing.",
        })

    def test_publication_requires_owner_onboarding_and_current_version(self):
        self.assertEqual(self.transition("publish", 0).status_code, 400)
        self.assertEqual(self.transition("publish", 2).status_code, 409)
        self.assertEqual(self.transition("publish", 1).status_code, 200)
        self.assertEqual(self.transition("unpublish", 1).status_code, 409)
        retry = self.transition("publish", 2)

        self.assertEqual(retry.status_code, 200)
        self.assertEqual(retry.json()["version"], 2)
        other = User.objects.create(clerk_user_id="other-publisher", username="bob")
        self.client.force_authenticate(other)

        for action in ("publish", "unpublish"):
            self.assertEqual(self.transition(action, 2).status_code, 404)

        self.client.force_authenticate(User.objects.create(clerk_user_id="not-onboarded"))

        for action in ("publish", "unpublish"):
            self.assertEqual(self.transition(action, 2).status_code, 403)

        for action in ("publish", "unpublish"):
            response = self.public.post(f"{self.path}/{action}", {"version": 2}, format="json")

            self.assertEqual(response.status_code, 401)
            self.assertIn("no-store", response.headers["Cache-Control"])

    def test_public_lists_are_paginated_and_exclude_other_authors_and_drafts(self):
        other = User.objects.create(clerk_user_id="another-author", username="bob")
        self.client.force_authenticate(other)
        other_saved = self.client.post("/api/playgrounds", draft_payload(), format="json").json()
        self.client.post(f"/api/playgrounds/{other_saved['id']}/publish", {"version": 1}, format="json")
        self.client.force_authenticate(self.author)
        self.client.post("/api/playgrounds", draft_payload(title="Still private"), format="json")
        self.transition("publish", 1)
        response = self.public.get("/api/users/alice/playgrounds?size=25")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["totalElements"], 1)
        self.assertEqual(response.json()["items"][0]["id"], self.saved["id"])
        self.assertEqual(self.public.get("/api/users/alice/playgrounds?page=1").json()["items"], [])
        self.assertEqual(self.public.get("/api/users/alice/playgrounds?size=20").status_code, 400)
        self.assertEqual(self.public.get("/api/users/missing/playgrounds").status_code, 404)
        self.assertEqual(self.public.get("/api/playgrounds/not-a-uuid").status_code, 404)
        self.public.credentials(HTTP_AUTHORIZATION="Bearer invalid")

        self.assertEqual(self.public.get(self.path).status_code, 200)
        self.assertEqual(self.public.get("/api/users/alice/playgrounds").status_code, 200)
        self.assertEqual(self.client.delete(self.path + "?version=2").status_code, 204)
        self.assertEqual(self.public.get(self.path).status_code, 404)
        self.assertEqual(self.public.get("/api/users/alice/playgrounds").json()["items"], [])

    def test_public_version_starts_at_one_after_private_saves_and_restarts_on_republication(self):
        self.assertIsNone(self.saved["public_version"])
        payload = draft_payload(version=1, title="Private edit")
        payload.pop("request_id")
        saved = self.client.put(self.path, payload, format="json").json()

        self.assertEqual(saved["version"], 2)
        self.assertIsNone(saved["public_version"])
        published = self.transition("publish", 2).json()

        self.assertEqual(published["version"], 3)
        self.assertEqual(published["public_version"], 1)
        self.assertEqual(self.transition("publish", 3).json(), published)
        self.assertEqual(self.public.get(self.path).json()["public_version"], 1)
        unpublished = self.transition("unpublish", 3).json()

        self.assertIsNone(unpublished["public_version"])
        self.assertEqual(self.transition("publish", 4).json()["public_version"], 1)

    def test_public_version_advances_only_for_normalized_saved_content_changes(self):
        saved = self.transition("publish", 1).json()
        payload = draft_payload()
        payload.pop("request_id")

        for field, value in (
            ("title", "Changed title"), ("description", "Changed description"),
            ("markdown", "Changed documentation"), ("source", "int main() { return 1; }"),
            ("arguments", "--example"), ("tags", ["new_tag"]),
        ):
            with self.subTest(field=field):
                payload[field] = value
                response = self.client.put(
                    self.path, {**payload, "version": saved["version"]}, format="json"
                )

                self.assertEqual(response.status_code, 200)
                updated = response.json()
                self.assertEqual(updated["public_version"], saved["public_version"] + 1)
                self.assertEqual(updated["version"], saved["version"] + 1)
                saved = updated

        # Normalized title/tag input saves the same content, despite different spelling.
        equivalent = {**payload, "title": "  Changed title  ", "tags": ["NEW TAG", "new_tag"]}
        unchanged = self.client.put(
            self.path, {**equivalent, "version": saved["version"]}, format="json"
        ).json()

        self.assertEqual(unchanged["public_version"], 7)
        self.assertEqual(unchanged["version"], saved["version"] + 1)
        identical = self.client.put(
            self.path, {**payload, "version": unchanged["version"]}, format="json"
        ).json()

        self.assertEqual(identical["public_version"], 7)
        self.assertEqual(identical["version"], unchanged["version"] + 1)
        self.assertEqual(self.client.put(
            self.path, {**payload, "title": "Stale", "version": saved["version"]}, format="json"
        ).status_code, 409)
        self.assertEqual(self.client.put(
            self.path, {**payload, "title": "", "version": identical["version"]}, format="json"
        ).status_code, 400)
        self.assertEqual(self.transition("unpublish", saved["version"]).status_code, 409)
        self.assertEqual(self.public.get(self.path).json()["public_version"], 7)
        unpublished = self.transition("unpublish", identical["version"]).json()

        self.assertIsNone(unpublished["public_version"])
        self.assertEqual(self.transition("publish", unpublished["version"]).json()["public_version"], 1)
