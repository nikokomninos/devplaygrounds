"""Execution contracts are verified through the same HTTP boundary as drafts."""

from uuid import uuid4
from pathlib import Path
from tempfile import TemporaryDirectory
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from threading import Barrier
from unittest.mock import patch

from django.db import connections
from django.test import TestCase, TransactionTestCase
from django.utils import timezone
from rest_framework.test import APIClient

from api.models import User


class ExecutionAPIContext:
    def setUp(self):
        self.user = User.objects.create(clerk_user_id="execution-owner", username="execution_owner")
        self.other = User.objects.create(clerk_user_id="execution-other", username="execution_other")
        self.client = APIClient()
        self.client.force_authenticate(user=self.user)
        self.editor = str(uuid4())
        self.client.credentials(HTTP_X_EXECUTION_SESSION=self.editor)
        self.directory = TemporaryDirectory()
        self.addCleanup(self.directory.cleanup)
        key = Path(self.directory.name) / "key"
        key.write_text("test-only-worker-key-for-api-contracts")
        self.settings_context = self.settings(EXECUTION_WORKER_KEY_FILE=str(key))
        self.settings_context.enable()
        self.addCleanup(self.settings_context.disable)
        self.worker = APIClient()
        self.worker.credentials(HTTP_AUTHORIZATION="Bearer test-only-worker-key-for-api-contracts")

    def submit(self):
        response = self.client.post("/api/executions", {"source": "int main(){}", "arguments": '"Ada Lovelace" ""', "owner": str(self.other.pk)}, format="json")

        self.assertEqual(response.status_code, 202, response.content)

        return response.json()["id"]

    def claim(self):
        return self.worker.post("/internal/worker/jobs/claim", {}, format="json")


class ExecutionTests(ExecutionAPIContext, TestCase):
    def test_unsupported_execution_language_never_reaches_cpp_worker(self):
        response = self.client.post("/api/executions", {"source": "print(1)", "language": "unsupported"}, format="json")

        self.assertEqual(response.status_code, 400)
        self.assertIn("language", response.json()["errors"])


    def test_python_execution_claim_preserves_language_source_and_arguments(self):
        response = self.client.post("/api/executions", {
            "language": "python", "source": "print('你好')\n", "arguments": '"Ada Lovelace" ""',
        }, format="json")

        self.assertEqual(response.status_code, 202, response.content)
        claim = self.claim()

        self.assertEqual(claim.status_code, 200, claim.content)
        self.assertEqual(claim.json()["language"], "python")
        self.assertEqual(claim.json()["source"], "print('你好')\n")
        self.assertEqual(claim.json()["arguments"], ["Ada Lovelace", ""])

    def test_javascript_execution_claim_preserves_language_source_and_arguments(self):
        response = self.client.post("/api/executions", {
            "language": "javascript", "source": "console.log('你好')\n", "arguments": '"Ada Lovelace" ""',
        }, format="json")

        self.assertEqual(response.status_code, 202, response.content)
        claim = self.claim()

        self.assertEqual(claim.status_code, 200, claim.content)
        self.assertEqual(claim.json()["language"], "javascript")
        self.assertEqual(claim.json()["source"], "console.log('你好')\n")
        self.assertEqual(claim.json()["arguments"], ["Ada Lovelace", ""])

    def test_terminal_ticket_is_bound_to_the_requesting_editor(self):
        from django.core import signing

        job_id = self.submit()
        response = self.client.post(f"/api/executions/{job_id}/terminal-ticket", {}, format="json")

        self.assertEqual(response.status_code, 200, response.content)
        payload = signing.loads(response.json()["ticket"], salt="execution-terminal", max_age=10)

        self.assertEqual(payload, {"job": job_id, "owner": str(self.user.pk), "editor": self.editor})
        self.client.credentials(HTTP_X_EXECUTION_SESSION=str(uuid4()))

        self.assertEqual(self.client.post(f"/api/executions/{job_id}/terminal-ticket", {}, format="json").status_code, 404)


    def test_run_captures_unsaved_source_and_literal_arguments_without_saving_a_playground(self):
        response = self.client.post("/api/executions", {
            "source":"int main(){}", "arguments":'"Ada Lovelace" ""', "rows":24, "cols":80,
        }, format="json")

        self.assertEqual(response.status_code, 202, response.content[:300])
        job = response.json()

        self.assertEqual(job["state"], "QUEUED")
        self.assertEqual(self.client.get("/api/me/playgrounds").json()["totalElements"], 0)
        self.assertEqual(self.client.get(f"/api/executions/{job['id']}").status_code, 200)

        self.client.credentials(HTTP_X_EXECUTION_SESSION=str(uuid4()))

        self.assertEqual(self.client.get(f"/api/executions/{job['id']}").status_code, 404)

        self.client.force_authenticate(user=self.other)
        self.client.credentials(HTTP_X_EXECUTION_SESSION=self.editor)

        self.assertEqual(self.client.get(f"/api/executions/{job['id']}").status_code, 404)

    def test_private_claim_is_single_slot_and_reports_are_idempotent(self):
        job_id = self.submit()

        self.assertEqual(APIClient().post("/internal/worker/jobs/claim", {}, format="json").status_code, 403)
        claimed = self.claim()

        self.assertEqual(claimed.status_code, 200, claimed.content)
        claim = claimed.json()

        self.assertEqual(claim["source"], "int main(){}")
        self.assertEqual(claim["arguments"], ["Ada Lovelace", ""])
        self.assertEqual(claim["owner"], str(self.user.pk))

        self.client.force_authenticate(user=self.other)
        other_id = self.submit()

        self.assertEqual(self.claim().status_code, 204)
        report = {"lease": claim["lease"], "offset": 0, "events": [{"type": "running"}, {"type": "result", "outcome": "SUCCESS"}], "done": True}

        for _ in range(2):

            self.assertEqual(self.worker.post(f"/internal/worker/jobs/{job_id}/report", report, format="json").status_code, 204)

        self.assertEqual(self.claim().json()["id"], other_id)
        self.client.force_authenticate(user=self.user)
        finished = self.client.get(f"/api/executions/{job_id}").json()

        self.assertEqual(finished["outcome"], "SUCCESS")
        self.assertIsNotNone(finished["runtime_started_at"])

    def test_stop_waits_for_worker_cleanup_and_late_reports_cannot_revive_it(self):
        job_id = self.submit()
        claim = self.claim().json()
        path = f"/api/executions/{job_id}"

        for _ in range(2):

            self.assertEqual(self.client.post(path, {"type": "stop"}, format="json").status_code, 204)

        pending = self.client.get(path).json()

        self.assertFalse(pending["done"])
        self.assertTrue(pending["cancel_requested"])
        self.assertTrue(self.worker.post(f"/internal/worker/jobs/{job_id}/control", {"lease": claim["lease"]}, format="json").json()["stop"])
        result = {"lease": claim["lease"], "offset": 0, "events": [{"type": "result", "outcome": "CANCELLED"}], "done": True}

        self.assertEqual(self.worker.post(f"/internal/worker/jobs/{job_id}/report", result, format="json").status_code, 204)
        late = {"lease": claim["lease"], "offset": 1, "events": [{"type": "running"}]}

        self.assertEqual(self.worker.post(f"/internal/worker/jobs/{job_id}/report", late, format="json").status_code, 409)
        self.assertEqual(self.client.get(path).json()["outcome"], "CANCELLED")

        stream = self.client.get(path+"/events")

        self.assertEqual(stream["Content-Type"], "text/event-stream")
        from asgiref.sync import async_to_sync

        async def contents():
            return b"".join([chunk async for chunk in stream.streaming_content])

        self.assertIn(b'"outcome": "CANCELLED"', async_to_sync(contents)())

    def test_queue_expiry_and_lease_expiry_are_terminal_without_program_retries(self):
        now = timezone.now()

        with patch("api.views.executions.timezone.now", return_value=now):
            queued = self.submit()

        with patch("api.views.executions.timezone.now", return_value=now+timedelta(seconds=31)):

            self.assertEqual(self.claim().status_code, 204)
            self.assertEqual(self.client.get(f"/api/executions/{queued}").json()["outcome"], "QUEUE_TIMEOUT")
            running = self.submit()
            lease = self.claim().json()["lease"]

        with patch("api.views.executions.timezone.now", return_value=now+timedelta(seconds=212)):
            expired = self.client.get(f"/api/executions/{running}").json()

            self.assertEqual(expired["outcome"], "INFRASTRUCTURE_ERROR")
            self.assertEqual(self.claim().status_code, 204)
            late = {"lease": lease, "events": [{"type": "result", "outcome": "SUCCESS"}]}

            self.assertEqual(self.worker.post(f"/internal/worker/jobs/{running}/report", late, format="json").status_code, 409)
            self.assertEqual(self.client.get(f"/api/executions/{running}").json()["outcome"], "INFRASTRUCTURE_ERROR")

    def test_abandoned_session_requests_stop_and_transient_input_is_not_a_transcript(self):
        job_id = self.submit()
        claim = self.claim().json()
        worker_path = f"/internal/worker/jobs/{job_id}"
        report = {"lease": claim["lease"], "events": [{"type": "running"}]}

        self.assertEqual(self.worker.post(worker_path+"/report", report, format="json").status_code, 204)
        self.assertEqual(self.client.post(f"/api/executions/{job_id}", {"type": "input", "data": "c2VjcmV0Cg=="}, format="json").status_code, 204)
        controls = self.worker.post(worker_path+"/control", {"lease": claim["lease"]}, format="json").json()

        self.assertEqual(controls["commands"][0]["data"], "c2VjcmV0Cg==")
        self.assertNotIn("c2VjcmV0Cg==", self.client.get(f"/api/executions/{job_id}").content.decode())
        self.assertEqual(self.worker.post(worker_path+"/report", {"lease": claim["lease"], "offset": 1, "events": [], "ack": 1}, format="json").status_code, 204)
        self.assertEqual(self.worker.post(worker_path+"/control", {"lease": claim["lease"]}, format="json").json()["commands"], [])

        with patch("api.views.executions.timezone.now", return_value=timezone.now()+timedelta(seconds=11)):
            controls = self.worker.post(worker_path+"/control", {"lease": claim["lease"]}, format="json").json()

            self.assertTrue(controls["stop"])

    def test_source_arguments_and_account_access_are_validated(self):
        for body in [{"source": "x"*65537}, {"source": "", "arguments": '"unfinished'}, {"source": "", "arguments": "a "*65}]:

            self.assertEqual(self.client.post("/api/executions", body, format="json").status_code, 400)

        self.client.credentials()

        self.assertEqual(self.client.post("/api/executions", {"source": ""}, format="json").status_code, 400)
        self.assertEqual(APIClient().post("/api/executions", {"source": ""}, format="json").status_code, 401)
        self.user.username = None
        self.client.force_authenticate(user=self.user)

        self.assertEqual(self.client.post("/api/executions", {"source": ""}, format="json").status_code, 403)

    def test_controls_reject_non_object_json_without_a_server_error(self):
        job_id = self.submit()

        for body in [[], ["stop"], "stop"]:

            self.assertEqual(self.client.post(f"/api/executions/{job_id}", body, format="json").status_code, 400)

    def test_global_capacity_and_peer_protection_have_distinct_responses(self):
        for index in range(9):
            user = User.objects.create(clerk_user_id=f"capacity-{index}", username=f"capacity_{index}")
            self.client.force_authenticate(user=user)
            response = self.client.post("/api/executions", {"source": ""}, format="json", REMOTE_ADDR=f"10.0.0.{index+1}")

            self.assertEqual(response.status_code, 202 if index < 8 else 503)

    def test_shared_peer_limit_does_not_trust_forwarded_addresses(self):
        for index in range(4):
            user = User.objects.create(clerk_user_id=f"peer-{index}", username=f"peer_{index}")
            self.client.force_authenticate(user=user)
            response = self.client.post("/api/executions", {"source": ""}, format="json", HTTP_X_FORWARDED_FOR=f"10.0.0.{index+1}")

            self.assertEqual(response.status_code, 202 if index < 3 else 429)


class ConcurrentExecutionTests(ExecutionAPIContext, TransactionTestCase):
    def together(self, operations):
        barrier = Barrier(2)

        def submit(operation):
            path, headers, body = operation

            try:
                client = APIClient()
                client.force_authenticate(user=User.objects.get(pk=self.user.pk))
                client.credentials(**headers)
                barrier.wait(timeout=10)
                response = client.post(path, body, format="json")

                return response.status_code, response.json() if response.content else None
            finally:
                connections.close_all()

        with ThreadPoolExecutor(max_workers=2) as pool:
            return list(pool.map(submit, operations))

    def test_two_tabs_cannot_admit_two_outstanding_jobs(self):
        results = self.together([("/api/executions", {"HTTP_X_EXECUTION_SESSION": str(uuid4())}, {"source": "int main(){}"}) for _ in range(2)])

        self.assertEqual(sorted(code for code, _ in results), [202, 429])

    def test_claims_share_one_slot_and_cancel_racing_claim_never_resurrects_work(self):
        job_id = self.submit()
        self.client.force_authenticate(user=self.other)
        self.submit()
        claim_op = ("/internal/worker/jobs/claim", {"HTTP_AUTHORIZATION": "Bearer test-only-worker-key-for-api-contracts"}, {})
        results = self.together([claim_op, claim_op])

        self.assertEqual(sorted(code for code, _ in results), [200, 204])
        self.assertEqual(next(value for code, value in results if code == 200)["id"], job_id)

    def test_stop_racing_claim_either_cancels_queue_or_requests_worker_cleanup(self):
        job_id = self.submit()
        results = self.together([
            (f"/api/executions/{job_id}", {"HTTP_X_EXECUTION_SESSION": self.editor}, {"type": "stop"}),
            ("/internal/worker/jobs/claim", {"HTTP_AUTHORIZATION": "Bearer test-only-worker-key-for-api-contracts"}, {}),
        ])

        self.assertEqual(results[0][0], 204)
        state = self.client.get(f"/api/executions/{job_id}").json()

        if results[1][0] == 204:

            self.assertEqual(state["outcome"], "CANCELLED")
        else:

            self.assertEqual(results[1][0], 200)
            self.assertTrue(state["cancel_requested"])
            self.assertFalse(state["done"])

