"""Public reader runs use private visitor identities through the HTTP boundary."""

from concurrent.futures import ThreadPoolExecutor
from threading import Barrier
from uuid import uuid4

from rest_framework.test import APIClient
from django.db import connections
from django.test import TestCase, TransactionTestCase

from api.models import Playground
from api.tests.test_executions import ExecutionAPIContext


class ReaderExecutionTests(ExecutionAPIContext, TestCase):
    def setUp(self):
        super().setUp()
        self.playground = Playground.objects.create(
            author=self.user, status=Playground.Status.PUBLISHED, source="author source",
        )
        self.visitor = APIClient()
        self.visitor.credentials(HTTP_X_EXECUTION_SESSION=self.editor)
        self.identity_response = self.visitor.post("/api/executions/identity", {}, format="json")

    def run_example(self, client=None):
        return (client or self.visitor).post("/api/executions", {
            "source": "reader source", "playground_id": str(self.playground.pk),
        }, format="json")

    def test_identity_bootstrap_reuses_cookie_and_is_required_before_submission(self):
        self.visitor.cookies.clear()

        self.assertEqual(self.run_example().status_code, 401)
        response = self.visitor.post("/api/executions/identity", {}, format="json")

        self.assertEqual(response.status_code, 204)
        original = self.visitor.cookies["execution_visitor"].value
        self.assertTrue(response.cookies["execution_visitor"]["httponly"])
        self.assertEqual(response.cookies["execution_visitor"]["samesite"], "Lax")
        repeated = self.visitor.post("/api/executions/identity", {}, format="json")

        self.assertEqual(repeated.status_code, 204)
        self.assertEqual(self.visitor.cookies["execution_visitor"].value, original)
        self.assertNotIn("execution_visitor", repeated.cookies)
        self.assertEqual(self.run_example().status_code, 202)

    def test_anonymous_run_is_private_to_visitor_and_editor(self):
        response = self.run_example()

        self.assertEqual(response.status_code, 202, response.content)
        job_id = response.json()["id"]
        path = f"/api/executions/{job_id}"

        self.assertTrue(self.identity_response.cookies["execution_visitor"]["httponly"])
        self.assertEqual(self.identity_response.cookies["execution_visitor"]["samesite"], "Lax")
        self.assertEqual(self.visitor.get(path).status_code, 200)
        self.assertEqual(self.visitor.post(path+"/terminal-ticket", {}, format="json").status_code, 200)
        stranger = APIClient()
        stranger.credentials(HTTP_X_EXECUTION_SESSION=self.editor)

        for endpoint in [path, path+"/events"]:
            self.assertEqual(stranger.get(endpoint).status_code, 404)

        for endpoint, body in [(path, {"type": "stop"}), (path, {"type": "resize", "rows": 24, "cols": 80}), (path, {"type": "input", "data": "YQ=="}), (path+"/terminal-ticket", {})]:
            self.assertEqual(stranger.post(endpoint, body, format="json").status_code, 404)

        self.visitor.credentials(HTTP_X_EXECUTION_SESSION=str(uuid4()))

        self.assertEqual(self.visitor.get(path).status_code, 404)
        self.assertEqual(self.visitor.get(path+"/events").status_code, 404)

        for endpoint, body in [(path, {"type": "stop"}), (path, {"type": "input", "data": "YQ=="}), (path, {"type": "resize", "rows": 24, "cols": 80}), (path+"/terminal-ticket", {})]:
            self.assertEqual(self.visitor.post(endpoint, body, format="json").status_code, 404)

    def test_reader_runs_capture_edits_and_do_not_change_author_content(self):
        response = self.run_example()

        self.assertEqual(response.status_code, 202)
        claim = self.claim().json()

        self.assertEqual(claim["source"], "reader source")
        self.assertTrue(claim["owner"].startswith("anon:"))
        self.assertEqual(self.client.get(f"/api/me/playgrounds/{self.playground.pk}").json()["source"], "author source")
        from django.core import signing
        ticket = self.visitor.post(f"/api/executions/{claim['id']}/terminal-ticket", {}, format="json").json()["ticket"]

        self.assertEqual(signing.loads(ticket, salt="execution-terminal")["owner"], claim["owner"])

    def test_only_public_playgrounds_admit_reader_runs_and_withdrawal_keeps_active_runs(self):
        response = self.run_example()

        self.assertEqual(response.status_code, 202)
        path = f"/api/executions/{response.json()['id']}"
        self.playground.status = Playground.Status.DRAFT
        self.playground.save()

        self.assertEqual(self.run_example().status_code, 404)
        self.assertEqual(self.visitor.get(path).status_code, 200)
        playground_id = self.playground.pk
        self.playground.delete()
        self.playground.pk = playground_id

        self.assertEqual(self.run_example().status_code, 404)
        self.assertEqual(self.visitor.get(path).status_code, 200)
        self.assertEqual(self.visitor.post(path, {"type": "stop"}, format="json").status_code, 204)

    def test_signed_in_readers_can_run_another_authors_public_example(self):
        self.client.force_authenticate(user=self.other)

        self.assertEqual(self.run_example(self.client).status_code, 202)
        self.playground.status = Playground.Status.DRAFT
        self.playground.save()

        self.assertEqual(self.run_example(self.client).status_code, 404)

    def test_signed_in_reader_without_onboarding_can_run_public_but_not_private_examples(self):
        self.other.username = None
        self.other.save()
        self.client.force_authenticate(user=self.other)

        self.assertEqual(self.run_example(self.client).status_code, 202)

    def test_anonymous_visitor_limit_is_shared_across_editors(self):
        self.assertEqual(self.run_example().status_code, 202)
        self.visitor.credentials(HTTP_X_EXECUTION_SESSION=str(uuid4()))

        self.assertEqual(self.run_example().status_code, 429)
        self.visitor.credentials(HTTP_X_EXECUTION_SESSION=self.editor)

    def test_anonymous_rate_limit_allows_ten_submissions_per_minute(self):
        for _ in range(10):
            response = self.run_example()

            self.assertEqual(response.status_code, 202, response.content)
            path = f"/api/executions/{response.json()['id']}"

            self.assertEqual(self.visitor.post(path, {"type": "stop"}, format="json").status_code, 204)

        self.assertEqual(self.run_example().status_code, 429)

    def test_forged_cookie_cannot_access_an_existing_run(self):
        response = self.run_example()
        stranger = APIClient()
        stranger.credentials(HTTP_X_EXECUTION_SESSION=self.editor)
        stranger.cookies["execution_visitor"] = "forged"

        self.assertEqual(stranger.get(f"/api/executions/{response.json()['id']}").status_code, 404)


class ReaderExecutionConcurrencyTests(ExecutionAPIContext, TransactionTestCase):
    def test_shared_anonymous_visitor_cannot_admit_two_concurrent_editor_runs(self):
        playground = Playground.objects.create(author=self.user, status=Playground.Status.PUBLISHED)
        browser = APIClient()
        response = browser.post("/api/executions/identity", {}, format="json")

        self.assertEqual(response.status_code, 204)
        cookie = browser.cookies["execution_visitor"].value
        barrier = Barrier(2)

        def submit(_):
            client = APIClient()
            client.cookies["execution_visitor"] = cookie
            client.credentials(HTTP_X_EXECUTION_SESSION=str(uuid4()))

            try:
                barrier.wait(timeout=10)
                response = client.post("/api/executions", {"source": "reader", "playground_id": str(playground.pk)}, format="json")

                return response.status_code, bool(response.cookies)
            finally:
                connections.close_all()

        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(submit, [0, 1]))

        self.assertEqual(sorted(status for status, _ in results), [202, 429])
        self.assertFalse(any(cookies for _, cookies in results))

    def test_unpublishing_racing_submission_blocks_all_later_reader_runs(self):
        playground = Playground.objects.create(author=self.user, status=Playground.Status.PUBLISHED)
        barrier = Barrier(2)

        def operation(publish):
            client = APIClient()
            client.force_authenticate(user=self.user if publish else self.other)
            client.credentials(HTTP_X_EXECUTION_SESSION=self.editor)

            try:
                barrier.wait(timeout=10)

                if publish:
                    response = client.post(f"/api/playgrounds/{playground.pk}/unpublish", {"version": 1}, format="json")
                else:
                    response = client.post("/api/executions", {"source": "reader", "playground_id": str(playground.pk)}, format="json")

                return response.status_code, response.json()
            finally:
                connections.close_all()

        with ThreadPoolExecutor(max_workers=2) as pool:
            unpublished, submitted = list(pool.map(operation, [True, False]))

        self.assertEqual(unpublished[0], 200)
        self.assertIn(submitted[0], [202, 404])
        self.client.force_authenticate(user=self.other)
        denied = self.client.post("/api/executions", {"source": "reader", "playground_id": str(playground.pk)}, format="json")

        self.assertEqual(denied.status_code, 404)

        if submitted[0] == 202:
            self.assertEqual(self.client.get(f"/api/executions/{submitted[1]['id']}").status_code, 200)
