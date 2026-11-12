"""Relays authenticated live terminal bytes; durable job status stays in the API."""

import asyncio
import json
from pathlib import Path
from uuid import UUID

from asgiref.sync import sync_to_async
from django.conf import settings
from django.core import signing
from django.db import close_old_connections
from django.utils import timezone
from websockets.asyncio.client import connect
from websockets.exceptions import ConnectionClosed, InvalidHandshake

from api.models import ExecutionJob


def terminal_identity(ticket, job_id):
    """Checks ticket age and current ownership without refreshing disconnect grace."""
    close_old_connections()

    try:
        identity = signing.loads(ticket, salt="execution-terminal", max_age=10)

        if not isinstance(identity, dict) or identity.get("job") != job_id:
            raise ValueError("Invalid terminal identity")

        owner = identity["owner"]

        if owner.startswith("anon:"):
            requester = {"anonymous_visitor": UUID(owner.removeprefix("anon:")), "requester__isnull": True}
        else:
            requester = {"requester_id": int(owner)}

        job = ExecutionJob.objects.filter(
            pk=job_id, **requester, editor_session=identity["editor"],
            state=ExecutionJob.State.RUNNING, cancel_requested=False,
            lease_expires_at__gt=timezone.now(),
        ).first()

        if job is None:
            raise ValueError("Terminal session unavailable")

        return identity, Path(settings.EXECUTION_WORKER_KEY_FILE).read_text().strip()
    finally:
        close_old_connections()


async def terminal_socket(scope, receive, send):
    """Owns one bounded relay; disconnecting either peer closes the other."""
    headers = dict(scope.get("headers", []))
    origin = headers.get(b"origin", b"").decode("latin-1")

    if origin not in settings.CLERK_AUTHORIZED_PARTIES:
        await send({"type": "websocket.close", "code": 1008})

        return

    try:
        job_id = str(UUID(scope["path"].removeprefix("/ws/executions/")))

        if (await receive())["type"] != "websocket.connect":
            return

        await send({"type": "websocket.accept"})
        message = await asyncio.wait_for(receive(), timeout=5)
        text = message.get("text", "")

        if len(text) > 4096:
            raise ValueError("Invalid terminal authentication")

        identity, key = await sync_to_async(terminal_identity, thread_sensitive=True)(json.loads(text)["ticket"], job_id)

        if len(key) < 32:
            raise ValueError("Worker credential unavailable")

        base = settings.EXECUTION_WORKER_URL.rstrip("/")
        url = base.replace("https://", "wss://", 1).replace("http://", "ws://", 1)

        async with connect(
            f"{url}/sessions/{job_id}/terminal", proxy=None, compression=None,
            additional_headers={"Authorization": "Bearer "+key, "X-Execution-Owner": identity["owner"], "X-Execution-Session": identity["editor"]},
            open_timeout=5, close_timeout=1, max_size=512*1024, max_queue=8,
        ) as worker:
            async def browser_to_worker():
                while True:
                    message = await receive()

                    if message["type"] == "websocket.disconnect":
                        return

                    text = message.get("text", "")

                    if not text or len(text) > 16384:
                        raise ValueError("Invalid terminal control")

                    await asyncio.wait_for(worker.send(text), timeout=1)

            async def worker_to_browser():
                async for text in worker:
                    await asyncio.wait_for(send({"type": "websocket.send", "text": text}), timeout=1)

            tasks = [asyncio.create_task(browser_to_worker()), asyncio.create_task(worker_to_browser())]

            try:
                done, _ = await asyncio.wait(tasks, timeout=150, return_when=asyncio.FIRST_COMPLETED)

                for task in done:
                    task.result()
            finally:
                for task in tasks:
                    task.cancel()

                await asyncio.gather(*tasks, return_exceptions=True)
    except (OSError, ValueError, KeyError, TypeError, signing.BadSignature, TimeoutError, ConnectionClosed, InvalidHandshake):
        pass
    finally:
        try:
            await send({"type": "websocket.close", "code": 1000})
        except (OSError, RuntimeError):
            # A peer that already disconnected cannot receive a closing frame.
            pass
