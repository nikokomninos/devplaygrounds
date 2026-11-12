from concurrent.futures import ThreadPoolExecutor
from threading import Barrier

from django.db import connections
from django.test import TransactionTestCase
from rest_framework.test import APIClient

from api.models import Playground, User
from api.tests.test_playgrounds import draft_payload


class ConcurrentPlaygroundTests(TransactionTestCase):
    def setUp(self):
        self.user = User.objects.create(clerk_user_id="concurrent_author", username="author")
        self.client = APIClient()
        self.client.force_authenticate(user=self.user)

    def submit_together(self, requests):
        barrier = Barrier(2)

        def submit(values):
            user_id, method, path, payload = values

            try:
                client = APIClient()
                client.force_authenticate(user=User.objects.get(pk=user_id))
                barrier.wait(timeout=10)
                response = getattr(client, method)(path, payload, format="json")

                return response.status_code, response.json() if response.content else None
            finally:
                connections.close_all()

        with ThreadPoolExecutor(max_workers=2) as executor:
            return list(executor.map(submit, requests))

    def test_simultaneous_creation_retries_return_one_draft(self):
        payload = draft_payload()
        request = (self.user.pk, "post", "/api/playgrounds", payload)
        results = self.submit_together([request, request])
        self.assertEqual(sorted(code for code, _ in results), [200, 201])
        self.assertEqual(results[0][1], results[1][1])
        self.assertEqual(self.client.get("/api/me/playgrounds").json()["totalElements"], 1)

    def test_simultaneous_creation_cannot_exceed_account_limit(self):
        Playground.objects.bulk_create([Playground(author=self.user) for _ in range(99)])
        results = self.submit_together([
            (self.user.pk, "post", "/api/playgrounds", draft_payload()),
            (self.user.pk, "post", "/api/playgrounds", draft_payload()),
        ])

        self.assertEqual(sorted(code for code, _ in results), [201, 409])
        self.assertEqual(self.client.get("/api/me/playgrounds").json()["totalElements"], 100)

    def test_simultaneous_saves_have_one_winner_with_consistent_content_and_tags(self):
        saved = self.client.post("/api/playgrounds", draft_payload(), format="json").json()
        payload = draft_payload(version=1)
        payload.pop("request_id")
        results = self.submit_together([
            (self.user.pk, "put", f"/api/playgrounds/{saved['id']}",
             {**payload, "title": "First", "tags": ["first tag"]}),
            (self.user.pk, "put", f"/api/playgrounds/{saved['id']}",
             {**payload, "title": "Second", "tags": ["second tag"]}),
        ])

        self.assertEqual(sorted(code for code, _ in results), [200, 409])
        winner = next(data for code, data in results if code == 200)
        reopened = self.client.get(f"/api/me/playgrounds/{saved['id']}").json()
        self.assertEqual(reopened, winner)
        self.assertEqual(reopened["version"], 2)

    def test_save_racing_delete_never_removes_a_newer_saved_version(self):
        saved = self.client.post("/api/playgrounds", draft_payload(), format="json").json()
        payload = draft_payload(version=1, title="Newer version")
        payload.pop("request_id")
        results = self.submit_together([
            (self.user.pk, "put", f"/api/playgrounds/{saved['id']}", payload),
            (self.user.pk, "delete", f"/api/playgrounds/{saved['id']}?version=1", None),
        ])

        codes = sorted(code for code, _ in results)
        self.assertIn(codes, ([200, 409], [204, 404]))
        reopened = self.client.get(f"/api/me/playgrounds/{saved['id']}")

        if codes == [200, 409]:
            self.assertEqual(reopened.json()["title"], "Newer version")
            self.assertEqual(reopened.json()["version"], 2)
        else:
            self.assertEqual(reopened.status_code, 404)

    def test_two_authors_can_create_the_same_normalized_tags_concurrently(self):
        other = User.objects.create(clerk_user_id="other_author", username="other")
        results = self.submit_together([
            (self.user.pk, "post", "/api/playgrounds", draft_payload(tags=["shared tag", "another tag"])),
            (other.pk, "post", "/api/playgrounds", draft_payload(tags=["Another Tag", "Shared Tag"])),
        ])

        self.assertEqual([code for code, _ in results], [201, 201])
        self.assertEqual(results[0][1]["tags"], ["another_tag", "shared_tag"])
        self.assertEqual(results[1][1]["tags"], ["another_tag", "shared_tag"])

    def test_publish_racing_save_never_publishes_unreviewed_content(self):
        saved = self.client.post("/api/playgrounds", draft_payload(), format="json").json()
        path = f"/api/playgrounds/{saved['id']}"
        content = draft_payload(version=1, title="Concurrent change")
        content.pop("request_id")
        results = self.submit_together([
            (self.user.pk, "post", path + "/publish", {"version": 1}),
            (self.user.pk, "put", path, content),
        ])

        self.assertEqual(sorted(code for code, _ in results), [200, 409])
        reopened = self.client.get(f"/api/me/playgrounds/{saved['id']}").json()
        published = APIClient().get(path)

        if results[0][0] == 200:
            self.assertEqual(published.status_code, 200)
            self.assertEqual(published.json()["title"], saved["title"])
            self.assertEqual(reopened["status"], "PUBLISHED")
        else:
            self.assertEqual(published.status_code, 404)
            self.assertEqual(reopened["title"], "Concurrent change")
            self.assertEqual(reopened["status"], "DRAFT")

        self.assertEqual(reopened["version"], 2)

    def test_publish_racing_delete_never_resurrects_deleted_content(self):
        saved = self.client.post("/api/playgrounds", draft_payload(), format="json").json()
        path = f"/api/playgrounds/{saved['id']}"
        results = self.submit_together([
            (self.user.pk, "post", path + "/publish", {"version": 1}),
            (self.user.pk, "delete", path + "?version=1", None),
        ])
        codes = sorted(code for code, _ in results)

        self.assertIn(codes, ([200, 409], [204, 404]))
        public = APIClient().get(path)

        if codes == [200, 409]:
            self.assertEqual(public.status_code, 200)
            self.assertEqual(public.json()["version"], 2)
        else:
            self.assertEqual(public.status_code, 404)
            self.assertEqual(self.client.get(f"/api/me/playgrounds/{saved['id']}").status_code, 404)
