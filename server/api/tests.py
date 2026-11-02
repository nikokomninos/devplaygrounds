from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from threading import Barrier
from types import SimpleNamespace
from unittest.mock import patch

import jwt
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from django.db import connections
from django.test import SimpleTestCase, TestCase, TransactionTestCase, override_settings

from rest_framework.test import APIClient

from api.models import User


class StatusTests(SimpleTestCase):
    def test_status_with_and_without_trailing_slash(self):
        for path in ("/api", "/api/"):
            with self.subTest(path=path):
                response = self.client.get(path)
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response.json(), {"status": "Alive"})

    def test_head_is_supported(self):
        response = self.client.head("/api")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.content, b"")

    def test_mutations_are_not_allowed(self):
        for method in ("post", "put", "patch", "delete"):
            with self.subTest(method=method):
                response = getattr(self.client, method)("/api")
                self.assertEqual(response.status_code, 405)

    def test_auth_and_old_health_routes_do_not_exist(self):
        for path in ("/api/auth/csrf", "/actuator/health"):
            with self.subTest(path=path):
                self.assertEqual(self.client.get(path).status_code, 404)


class ClerkAuthenticationTests(TestCase):
    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
        cls.public_key = cls.key.public_key().public_bytes(
            serialization.Encoding.PEM,
            serialization.PublicFormat.SubjectPublicKeyInfo,
        ).decode()

    def setUp(self):
        self.settings_override = override_settings(
            CLERK_JWT_KEY=self.public_key,
            CLERK_SECRET_KEY="",
            CLERK_AUTHORIZED_PARTIES=["http://localhost:3000"],
        )
        self.settings_override.enable()
        self.addCleanup(self.settings_override.disable)

    def token(self, **claims):
        now = datetime.now(timezone.utc)
        return jwt.encode(
            {
                "sub": "user_test",
                "iss": "https://test.clerk.accounts.dev",
                "azp": "http://localhost:3000",
                "iat": now,
                "nbf": now,
                "exp": now + timedelta(minutes=1),
                **claims,
            },
            self.key,
            algorithm="RS256",
        )

    def test_verified_identity_creates_and_reuses_user(self):
        token = self.token()
        for path in ("/api/me", "/api/me/"):
            response = self.client.get(path, HTTP_AUTHORIZATION=f"Bearer {token}")
            self.assertEqual(response.status_code, 200)
            data = response.json()
            self.assertEqual(data["id"], User.objects.get().pk)
            self.assertIsNone(data["username"])
            self.assertFalse(data["onboarding_complete"])
            self.assertNotIn("clerk_user_id", data)
            self.assertEqual(User.objects.get().clerk_user_id, "user_test")
        self.assertEqual(User.objects.count(), 1)

    def test_invalid_requests_do_not_create_users(self):
        expired = datetime.now(timezone.utc) - timedelta(minutes=1)
        tampered = self.token(sub="user_attacker").split(".")
        tampered[2] = "a" * len(tampered[2])
        for header in (
            None,
            "Bearer broken",
            "Bearer",
            "Basic credentials",
            "Bearer " + self.token(exp=expired),
            "Bearer " + self.token(azp="https://untrusted.example"),
            "Bearer " + self.token(azp=None),
            "Bearer " + self.token(sub=""),
            "Bearer " + ".".join(tampered),
        ):
            with self.subTest(header_type=header and header.split()[0]):
                headers = None if header is None else {"Authorization": header}
                response = self.client.get("/api/me", headers=headers)
                self.assertEqual(response.status_code, 401)
                self.assertEqual(response.headers["WWW-Authenticate"], "Bearer")
        self.assertFalse(User.objects.exists())

    def test_cookie_alone_is_not_accepted(self):
        self.client.cookies["__session"] = self.token()
        self.assertEqual(self.client.get("/api/me").status_code, 401)
        self.assertFalse(User.objects.exists())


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


class ConcurrentOnboardingTests(TransactionTestCase):
    def submit_together(self, submissions):
        barrier = Barrier(2)

        def submit(values):
            user_id, username = values
            try:
                client = APIClient()
                client.force_authenticate(user=User.objects.get(pk=user_id))
                barrier.wait(timeout=10)
                return client.post(
                    "/api/auth/onboarding", {"username": username}, format="json"
                ).status_code
            finally:
                connections.close_all()

        with ThreadPoolExecutor(max_workers=2) as executor:
            return sorted(executor.map(submit, submissions))

    def test_same_user_cannot_claim_two_usernames(self):
        user = User.objects.create(clerk_user_id="concurrent_user")
        self.assertEqual(self.submit_together([(user.pk, "alice"), (user.pk, "bob")]), [200, 400])
        user.refresh_from_db()
        self.assertIn(user.username, ("alice", "bob"))

    def test_two_users_cannot_claim_same_username(self):
        first = User.objects.create(clerk_user_id="first")
        second = User.objects.create(clerk_user_id="second")
        self.assertEqual(self.submit_together([(first.pk, "alice"), (second.pk, "ALICE")]), [200, 400])
        self.assertEqual(User.objects.filter(username="alice").count(), 1)


@override_settings(CLERK_SECRET_KEY="sk_test_mock")
class AvatarTests(SimpleTestCase):
    def setUp(self):
        from django.core.cache import cache
        cache.clear()
        self.addCleanup(cache.clear)

    @patch("api.avatars.Clerk")
    def test_clerk_photo_is_cached_without_exposing_account_data(self, clerk):
        from api.avatars import get_avatar_url
        get = clerk.return_value.__enter__.return_value.users.get
        get.return_value = SimpleNamespace(has_image=True, image_url="https://img.clerk.com/avatar")
        self.assertEqual(get_avatar_url("avatar_user"), "https://img.clerk.com/avatar")
        self.assertEqual(get_avatar_url("avatar_user"), "https://img.clerk.com/avatar")
        get.assert_called_once_with(user_id="avatar_user", timeout_ms=2000, retries=None)

    @patch("api.avatars.Clerk")
    def test_missing_photo_and_clerk_outage_use_default_avatar(self, clerk):
        from api.avatars import get_avatar_url
        from httpx import HTTPError
        get = clerk.return_value.__enter__.return_value.users.get
        get.return_value = SimpleNamespace(has_image=False, image_url="https://img.clerk.com/default")
        self.assertIsNone(get_avatar_url("no_photo"))
        get.side_effect = HTTPError("offline")
        self.assertIsNone(get_avatar_url("offline_user"))

    @override_settings(CLERK_SECRET_KEY="")
    @patch("api.avatars.Clerk")
    def test_missing_credentials_do_not_contact_clerk(self, clerk):
        from api.avatars import get_avatar_url
        self.assertIsNone(get_avatar_url("missing_key"))
        clerk.assert_not_called()
