from unittest.mock import patch

from django.test import TestCase
from rest_framework.test import APIClient
from api.models import User


class ProfileTests(TestCase):
    def setUp(self):
        avatar = patch("api.serializers.get_avatar_url", return_value=None)
        avatar.start()
        self.addCleanup(avatar.stop)
        self.user = User.objects.create(clerk_user_id="user_profile")
        self.other = User.objects.create(clerk_user_id="user_other", username="taken")
        self.client = APIClient()
        self.client.force_authenticate(user=self.user)

    def test_existing_user_can_read_incomplete_profile_without_updating_timestamp(self):
        response = self.client.get("/api/me")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(set(response.data), {
            "id", "username", "display_name", "bio", "created_at", "updated_at",
            "onboarding_complete",
        })
        self.assertIsNone(response.data["username"])
        self.assertFalse(response.data["onboarding_complete"])
        self.user.refresh_from_db()
        before = self.user.updated_at
        self.client.get("/api/me")
        self.user.refresh_from_db()
        self.assertEqual(self.user.updated_at, before)

    def test_onboarding_normalizes_and_cannot_replace_username(self):
        before = self.user.updated_at
        response = self.client.post("/api/auth/onboarding", {"username": " Alice_123 "}, format="json")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["username"], "alice_123")
        self.assertTrue(response.data["onboarding_complete"])
        self.user.refresh_from_db()
        self.assertGreater(self.user.updated_at, before)
        self.assertEqual(self.client.post("/api/auth/onboarding/", {"username": "replacement"}).status_code, 400)
        self.user.refresh_from_db()
        self.assertEqual(self.user.username, "alice_123")

    def test_invalid_and_duplicate_usernames(self):
        for username in ("", "ab", "a" * 31, "bad-name", "has space", "álîce", "TAKEN", None):
            with self.subTest(username=username):
                response = self.client.post("/api/auth/onboarding", {"username": username}, format="json")
                self.assertEqual(response.status_code, 400)
                self.assertIn("username", response.data)

        self.assertEqual(self.client.post("/api/auth/onboarding", {}, format="json").status_code, 400)
        self.user.refresh_from_db()
        self.assertIsNone(self.user.username)

    def test_profile_edits_are_partial_and_only_affect_current_user(self):
        before_created = self.user.created_at
        before_updated = self.user.updated_at
        response = self.client.patch("/api/me/", {"display_name": "Alice", "bio": "Hello"}, format="json")
        self.assertEqual(response.status_code, 200)
        self.client.patch("/api/me", {"bio": "New bio"}, format="json")
        self.user.refresh_from_db()
        self.other.refresh_from_db()
        self.assertEqual(self.user.display_name, "Alice")
        self.assertEqual(self.user.bio, "New bio")
        self.assertEqual(self.user.created_at, before_created)
        self.assertGreater(self.user.updated_at, before_updated)
        self.assertEqual(self.other.display_name, "")
        self.assertEqual(self.other.bio, "")
        self.assertEqual(self.client.patch("/api/me", {"display_name": "", "bio": ""}, format="json").status_code, 200)

    def test_profile_limits_and_unknown_fields(self):
        for payload in (
            {"display_name": "x" * 81}, {"bio": "x" * 501},
            {"display_name": None}, {"username": "new_name"},
            {"id": self.other.pk}, {"clerk_user_id": "changed"},
            {"updated_at": "2020-01-01T00:00:00Z"},
        ):
            with self.subTest(fields=list(payload)):
                self.assertEqual(self.client.patch("/api/me", payload, format="json").status_code, 400)

        self.assertEqual(self.client.post("/api/auth/onboarding", {"username": "alice", "bio": "no"}, format="json").status_code, 400)
        self.assertEqual(self.client.patch("/api/me", {"display_name": "x" * 80, "bio": "x" * 500}, format="json").status_code, 200)

    def test_private_endpoints_require_authentication_and_prevent_caching(self):
        self.client = APIClient()

        for method, path in (("get", "/api/me"), ("patch", "/api/me"), ("post", "/api/auth/onboarding")):
            response = getattr(self.client, method)(path)
            self.assertEqual(response.status_code, 401)
            self.assertIn("no-store", response.headers["Cache-Control"])

    def test_public_profile_has_only_public_fields(self):
        self.client = APIClient()

        for path in ("/api/users/taken", "/api/users/TAKEN/"):
            response = self.client.get(path)
            self.assertEqual(response.status_code, 200)
            self.assertEqual(set(response.data), {"username", "display_name", "bio", "created_at", "avatar_url"})

        for username in ("missing", "None", str(self.user.pk)):
            self.assertEqual(self.client.get(f"/api/users/{username}").status_code, 404)
