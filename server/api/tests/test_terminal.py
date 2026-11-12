"""Exercises the public ASGI connection against a real WebSocket worker peer."""

import json
import time
from unittest.mock import patch

from asgiref.sync import async_to_sync
from asgiref.testing import ApplicationCommunicator
from django.test import TransactionTestCase
from websockets.asyncio.server import serve

from api.tests.test_executions import ExecutionAPIContext
from config.asgi import application


class TerminalTests(ExecutionAPIContext, TransactionTestCase):
    def scope(self, job_id, origin="http://localhost:3000"):
        return {"type": "websocket", "path": f"/ws/executions/{job_id}", "headers": [(b"origin", origin.encode())]}

    def test_origin_and_invalid_ticket_are_rejected_before_contacting_worker(self):
        job_id = self.submit()
        self.claim()

        async def check():
            with self.settings(CLERK_AUTHORIZED_PARTIES=["http://localhost:3000"]):
                wrong_origin = ApplicationCommunicator(application, self.scope(job_id, "https://attacker.example"))
                await wrong_origin.send_input({"type": "websocket.connect"})

                self.assertEqual((await wrong_origin.receive_output())["code"], 1008)
                await wrong_origin.wait()
                invalid = ApplicationCommunicator(application, self.scope(job_id))
                await invalid.send_input({"type": "websocket.connect"})

                self.assertEqual((await invalid.receive_output())["type"], "websocket.accept")
                await invalid.send_input({"type": "websocket.receive", "text": '{"ticket":"forged"}'})

                self.assertEqual((await invalid.receive_output())["type"], "websocket.close")
                await invalid.wait()

        async_to_sync(check)()

    def test_ticket_cannot_be_reused_for_another_execution_or_after_expiry(self):
        job_id = self.submit()
        self.claim()

        with patch("django.core.signing.time.time", return_value=time.time()-20):
            expired = self.client.post(f"/api/executions/{job_id}/terminal-ticket", {}, format="json").json()["ticket"]

        valid = self.client.post(f"/api/executions/{job_id}/terminal-ticket", {}, format="json").json()["ticket"]

        async def check():
            with self.settings(CLERK_AUTHORIZED_PARTIES=["http://localhost:3000"]):
                for identity, ticket in [(job_id, expired), ("00000000-0000-0000-0000-000000000000", valid)]:
                    browser = ApplicationCommunicator(application, self.scope(identity))
                    await browser.send_input({"type": "websocket.connect"})
                    await browser.receive_output()
                    await browser.send_input({"type": "websocket.receive", "text": json.dumps({"ticket": ticket})})

                    self.assertEqual((await browser.receive_output())["type"], "websocket.close")
                    await browser.wait()

        async_to_sync(check)()

    def test_authenticated_connection_relays_ordered_bytes_and_closes_worker_on_departure(self):
        job_id = self.submit()
        owner = self.claim().json()["owner"]
        self.assert_connection_relays(job_id, owner)

    def test_anonymous_connection_relays_private_terminal_bytes(self):
        from api.models import Playground

        playground = Playground.objects.create(author=self.user, status=Playground.Status.PUBLISHED)
        from rest_framework.test import APIClient

        self.client = APIClient()
        self.client.credentials(HTTP_X_EXECUTION_SESSION=self.editor)
        self.assertEqual(self.client.post("/api/executions/identity", {}, format="json").status_code, 204)
        response = self.client.post("/api/executions", {"source": "reader", "playground_id": str(playground.pk)}, format="json")

        self.assertEqual(response.status_code, 202)
        owner = self.claim().json()["owner"]

        self.assertTrue(owner.startswith("anon:"))
        self.assert_connection_relays(response.json()["id"], owner)

    def assert_connection_relays(self, job_id, owner):
        ticket = self.client.post(f"/api/executions/{job_id}/terminal-ticket", {}, format="json").json()["ticket"]
        headers = {}
        inputs = []

        async def check():
            import asyncio
            closed = asyncio.Event()

            async def peer(connection):
                headers.update(connection.request.headers)

                try:
                    await connection.send('{"type":"snapshot","events":[],"done":false}')
                    inputs.append(json.loads(await connection.recv()))
                    await connection.send('{"type":"event","event":{"type":"output","data":"eA=="}}')
                    await connection.wait_closed()
                finally:
                    closed.set()

            async with serve(peer, "127.0.0.1", 0) as worker:
                port = worker.sockets[0].getsockname()[1]

                with self.settings(CLERK_AUTHORIZED_PARTIES=["http://localhost:3000"], EXECUTION_WORKER_URL=f"http://127.0.0.1:{port}"):
                    browser = ApplicationCommunicator(application, self.scope(job_id))
                    await browser.send_input({"type": "websocket.connect"})
                    await browser.receive_output()
                    await browser.send_input({"type": "websocket.receive", "text": json.dumps({"ticket": ticket})})
                    initial = await browser.receive_output()

                    self.assertEqual(json.loads(initial["text"])["type"], "snapshot")
                    await browser.send_input({"type": "websocket.receive", "text": '{"type":"input","data":"eA=="}'})
                    output = await browser.receive_output()

                    self.assertEqual(json.loads(output["text"])["event"]["data"], "eA==")
                    await browser.send_input({"type": "websocket.disconnect", "code": 1000})
                    await browser.wait()
                    await asyncio.wait_for(closed.wait(), 1)

        async_to_sync(check)()

        self.assertEqual(headers["x-execution-owner"], owner)
        self.assertEqual(headers["x-execution-session"], self.editor)
        self.assertEqual(headers["authorization"], "Bearer test-only-worker-key-for-api-contracts")
        self.assertEqual(inputs, [{"type": "input", "data": "eA=="}])
