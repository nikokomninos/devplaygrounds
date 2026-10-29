from django.test import SimpleTestCase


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
        for path in ("/api/me", "/api/auth/csrf", "/actuator/health"):
            with self.subTest(path=path):
                self.assertEqual(self.client.get(path).status_code, 404)
