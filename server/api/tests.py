from datetime import datetime, timedelta, timezone

import jwt
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from django.test import SimpleTestCase, TestCase, override_settings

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
            self.assertEqual(response.json(), {
                "id": User.objects.get().pk, "clerk_user_id": "user_test",
            })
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
