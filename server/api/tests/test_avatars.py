from types import SimpleNamespace
from unittest.mock import patch

from django.test import SimpleTestCase, override_settings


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

    @patch("api.avatars.Clerk")
    def test_deleted_clerk_user_falls_back_to_default_avatar(self, clerk):
        from clerk_backend_api.models import ClerkErrors, ClerkErrorsData
        from httpx import Request, Response

        from api.avatars import get_avatar_url

        get = clerk.return_value.__enter__.return_value.users.get
        get.side_effect = ClerkErrors(
            ClerkErrorsData(errors=[]),
            Response(404, request=Request("GET", "https://api.clerk.com/v1/users/deleted")),
        )

        self.assertIsNone(get_avatar_url("deleted_user"))
