"""Owns admission, requester access, controls, and lease-checked worker reports."""

import asyncio
import base64
import binascii
import hmac
import json
import time
from datetime import timedelta
from pathlib import Path
from uuid import UUID, uuid4

from django.conf import settings
from django.core import signing
from django.db import transaction
from django.db.models import Q
from django.core.serializers.json import DjangoJSONEncoder
from django.http import StreamingHttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from asgiref.sync import sync_to_async
from rest_framework import serializers
from rest_framework.exceptions import APIException, AuthenticationFailed, NotAuthenticated, NotFound, PermissionDenied, ValidationError
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from api.models import ExecutionJob, ExecutionQueue, Playground
from api.arguments import parse_arguments
from api.playground_serializers import UTF8TextField, TextField
from api.views.playgrounds import ProblemAPIView


ACTIVE = [ExecutionJob.State.QUEUED, ExecutionJob.State.RUNNING]
OUTCOMES = {"SUCCESS", "COMPILE_ERROR", "RUNTIME_ERROR", "TIMEOUT", "RESOURCE_LIMIT", "OUTPUT_LIMIT", "CANCELLED", "INFRASTRUCTURE_ERROR", "INPUT_LIMIT"}


class ExecutionUnavailable(APIException):
    status_code = 503
    default_detail = "Execution capacity is busy. Please try again."
    default_code = "execution_unavailable"


class ExecutionLimited(APIException):
    status_code = 429
    default_detail = "Execution limit reached. Wait for your outstanding run or try again shortly."
    default_code = "execution_limit"


class ExecutionConflict(APIException):
    status_code = 409
    default_detail = "Execution state changed. Refresh its status."
    default_code = "execution_conflict"


class ExecutionSubmitSerializer(serializers.Serializer):
    language = serializers.ChoiceField(choices=Playground.Language.choices, default="cpp")
    source = UTF8TextField(max_bytes=65536, allow_blank=True, trim_whitespace=False)
    arguments = TextField(allow_blank=True, trim_whitespace=False, default="")
    rows = serializers.IntegerField(min_value=1, max_value=200, default=24)
    cols = serializers.IntegerField(min_value=1, max_value=500, default=80)
    playground_id = serializers.UUIDField(required=False, allow_null=True)

    def validate_arguments(self, value):
        try:
            return parse_arguments(value)
        except ValueError as error:
            raise serializers.ValidationError(str(error)) from error


def finish(job, outcome, now):
    """Purges transient input when terminal; retained results contain output only."""
    job.outcome = outcome
    job.state = ExecutionJob.State.FAILED if outcome in ("INFRASTRUCTURE_ERROR", "QUEUE_TIMEOUT") else ExecutionJob.State.COMPLETED
    job.finished_at = now
    job.commands = []


def recover(job, now):
    """Runs inside a row lock; expiry cannot be overwritten by a late report."""
    if job.state == ExecutionJob.State.QUEUED:
        if now - job.created_at >= timedelta(seconds=30):
            finish(job, "QUEUE_TIMEOUT", now)
        elif now - job.last_seen_at >= timedelta(seconds=10):
            finish(job, "CANCELLED", now)
    elif job.state == ExecutionJob.State.RUNNING:
        if job.lease_expires_at <= now:
            finish(job, "INFRASTRUCTURE_ERROR", now)
        elif now - job.last_seen_at >= timedelta(seconds=10):
            job.cancel_requested = True


def public_job(job):
    return {
        "id": str(job.id), "state": job.state, "phase": job.phase, "outcome": job.outcome,
        "events": job.events, "done": job.state not in ACTIVE,
        "cancel_requested": job.cancel_requested, "created_at": job.created_at,
        "runtime_started_at": job.runtime_started_at, "finished_at": job.finished_at,
        "runtime_seconds": 120, "toolchain": job.toolchain,
    }


def editor_identity(request):
    try:
        return UUID(request.headers.get("X-Execution-Session", ""))
    except ValueError:
        raise ValidationError({"editor_session": "A valid editor session is required."}) from None


class ExecutionAPIView(ProblemAPIView):
    permission_classes = [AllowAny]

    def requester(self, request, *, create=False):
        if request.user is not None:
            return {"requester": request.user, "anonymous_visitor": None}

        try:
            visitor = UUID(signing.loads(request.COOKIES.get("execution_visitor", ""), salt="execution-visitor"))
        except (signing.BadSignature, ValueError, TypeError):
            if not create:
                raise NotFound() from None

            visitor = uuid4()

        return {"requester": None, "anonymous_visitor": visitor}


class ExecutionIdentityView(ExecutionAPIView):
    """Initializes visitor ownership before an anonymous editor submits any work."""

    def post(self, request):
        response = Response(status=204)

        if request.user is not None:
            return response

        try:
            self.requester(request)
        except NotFound:
            requester = self.requester(request, create=True)
            response.set_cookie(
                "execution_visitor", signing.dumps(str(requester["anonymous_visitor"]), salt="execution-visitor"),
                httponly=True, secure=not settings.DEBUG, samesite="Lax", path="/api/executions",
            )

        return response


class ExecutionSubmitView(ExecutionAPIView):
    def post(self, request):
        if request.user is None and (not isinstance(request.data, dict) or not request.data.get("playground_id")):
            raise NotAuthenticated("A published playground is required for anonymous execution.")

        if (
            request.user is not None and not request.user.username
            and (not isinstance(request.data, dict) or not request.data.get("playground_id"))
        ):
            raise PermissionDenied("Complete onboarding before running private playgrounds.", code="onboarding_required")

        editor = editor_identity(request)
        try:
            requester = self.requester(request)
        except NotFound:
            raise NotAuthenticated("Initialize an execution visitor before submitting a run.") from None

        serializer = ExecutionSubmitSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        values = dict(serializer.validated_data)
        language = values["language"]
        playground_id = values.pop("playground_id", None)

        # Forwarded addresses are not trusted by default: peers sharing the BFF
        # share this conservative IP bucket until deployment proxy rules are set.
        peer = request.META.get("REMOTE_ADDR", "127.0.0.1")

        with transaction.atomic():
            if playground_id:
                # Match draft deletion's lock order before locking related jobs.
                access = Q(status=Playground.Status.PUBLISHED)

                if request.user is not None and request.user.username:
                    access |= Q(author=request.user)

                playground = get_object_or_404(Playground.objects.select_for_update().filter(access), pk=playground_id)

                if playground.language != language:
                    raise serializers.ValidationError({"language": "Execution language must match the playground."})

            ExecutionQueue.objects.select_for_update().get_or_create(pk=1)
            now = timezone.now()

            for old in ExecutionJob.objects.select_for_update().filter(state__in=ACTIVE):
                recover(old, now)
                old.save()

            outstanding = ExecutionJob.objects.filter(state__in=ACTIVE)

            if outstanding.filter(**requester).exists():
                raise ExecutionLimited()

            if outstanding.count() >= 8:
                raise ExecutionUnavailable()

            recent = ExecutionJob.objects.filter(created_at__gte=now-timedelta(minutes=1))

            if outstanding.filter(peer_ip=peer).count() >= 3 or recent.filter(peer_ip=peer).count() >= 30 or recent.filter(**requester).count() >= 10:
                raise ExecutionLimited()

            toolchain = {
                "cpp": "gcc-14.2.0-c++23",
                "python": "cpython-3.14.10",
                "javascript": "node-26.14.0",
            }[language]

            job = ExecutionJob.objects.create(toolchain=toolchain, **requester, editor_session=editor, playground_id=playground_id, peer_ip=peer, created_at=now, last_seen_at=now, **values)

        return Response(public_job(job), status=202, headers={"Location": f"/api/executions/{job.id}"})


class ExecutionDetailView(ExecutionAPIView):
    def owned(self, request, job_id):
        return get_object_or_404(ExecutionJob.objects.select_for_update(), pk=job_id, **self.requester(request), editor_session=editor_identity(request))

    def get(self, request, job_id):
        with transaction.atomic():
            job = self.owned(request, job_id)
            now = timezone.now()
            recover(job, now)
            job.last_seen_at = now
            job.save()

            return Response(public_job(job))

    def post(self, request, job_id):
        with transaction.atomic():
            job = self.owned(request, job_id)
            recover(job, timezone.now())

            if job.state not in ACTIVE:
                return Response(public_job(job))

            if not isinstance(request.data, dict):
                raise ValidationError({"type": "Execution controls must be a JSON object."})

            kind = request.data.get("type")

            if kind == "stop":
                job.cancel_requested = True

                if job.state == ExecutionJob.State.QUEUED:
                    finish(job, "CANCELLED", timezone.now())
            elif kind in ("input", "resize"):
                command = {"type": kind}

                if kind == "input":
                    try:
                        value = request.data["data"]
                        raw = base64.b64decode(value, validate=True)
                    except (KeyError, ValueError, TypeError, binascii.Error):
                        raise ValidationError({"data": "Invalid terminal input."}) from None

                    if len(raw) > 4096 or job.input_bytes+len(raw) > 65536 or len(job.commands) >= 16:
                        raise ExecutionLimited()

                    if job.phase != "RUNNING":
                        raise ExecutionConflict()

                    job.input_bytes += len(raw)
                    command["data"] = value
                else:
                    fields = {"rows": 200, "cols": 500}

                    for field, maximum in fields.items():
                        value = request.data.get(field)

                        if type(value) is not int or not 1 <= value <= maximum:
                            raise ValidationError({field: "Invalid terminal size."})

                        setattr(job, field, value)
                        command[field] = value

                    if len(job.commands) >= 16:
                        raise ExecutionLimited()

                job.command_sequence += 1
                command["sequence"] = job.command_sequence
                job.commands.append(command)
            else:
                raise ValidationError({"type": "Unknown execution control."})

            job.save()

            return Response(status=204)


class ExecutionEventsView(ExecutionDetailView):
    """Streams bounded snapshots; reconnect every four seconds to recheck auth."""

    def get(self, request, job_id):
        # Authorize before returning headers, so concealed resources remain 404.
        with transaction.atomic():
            self.owned(request, job_id)

        def snapshot():
            with transaction.atomic():
                job = self.owned(request, job_id)
                now = timezone.now()
                recover(job, now)
                job.last_seen_at = now
                job.save()

                return json.dumps(public_job(job), cls=DjangoJSONEncoder), job.state not in ACTIVE

        async def snapshots():
            deadline = time.monotonic() + 4
            previous = None

            while time.monotonic() < deadline:
                value, done = await sync_to_async(snapshot, thread_sensitive=True)()

                # Never hold a database lock while waiting for a browser to read.
                if value != previous:
                    yield f"data: {value}\n\n"
                    previous = value
                else:
                    yield ": heartbeat\n\n"

                if done:
                    return

                await asyncio.sleep(0.2)

        return StreamingHttpResponse(snapshots(), content_type="text/event-stream", headers={"Cache-Control": "no-store", "X-Accel-Buffering": "no"})


class ExecutionTerminalTicketView(ExecutionDetailView):
    """Issues a short-lived connection capability after normal author/editor checks."""

    def post(self, request, job_id):
        with transaction.atomic():
            job = self.owned(request, job_id)
            recover(job, timezone.now())
            job.save()

            if job.state not in ACTIVE or job.cancel_requested:
                raise ExecutionConflict()

            ticket = signing.dumps({"job": str(job.id), "owner": job.owner_identity, "editor": str(job.editor_session)}, salt="execution-terminal")

        return Response({"ticket": ticket})


class WorkerAPIView(ProblemAPIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    def check_permissions(self, request):
        try:
            key = Path(settings.EXECUTION_WORKER_KEY_FILE).read_text().strip()
        except OSError:
            key = ""

        if len(key) < 32 or not hmac.compare_digest(request.headers.get("Authorization", ""), "Bearer "+key):
            raise AuthenticationFailed("Invalid worker credential.")

        if not isinstance(request.data, dict):
            raise ValidationError({"body": "Worker requests must be a JSON object."})

    def leased(self, request, job_id):
        job = get_object_or_404(ExecutionJob.objects.select_for_update(), pk=job_id)
        now = timezone.now()
        recover(job, now)
        job.save()

        if str(job.lease) != str(request.data.get("lease", "")) or job.lease_expires_at is None or job.lease_expires_at <= now:
            raise ExecutionConflict()

        return job


class WorkerClaimView(WorkerAPIView):
    def post(self, request):
        with transaction.atomic():
            ExecutionQueue.objects.select_for_update().get_or_create(pk=1)
            now = timezone.now()

            for old in ExecutionJob.objects.select_for_update().filter(state__in=ACTIVE):
                recover(old, now)
                old.save()

            # A second coordinator cannot claim another job while a lease is live.
            if ExecutionJob.objects.filter(state=ExecutionJob.State.RUNNING).exists():
                return Response(status=204)

            job = ExecutionJob.objects.select_for_update(skip_locked=True).filter(state=ExecutionJob.State.QUEUED).order_by("created_at", "id").first()

            if job is None:
                return Response(status=204)

            job.state = ExecutionJob.State.RUNNING
            job.phase = "COMPILING"
            job.started_at = now
            job.lease = uuid4()
            # The sandbox's independent 145-second kill bound ends before reuse.
            job.lease_expires_at = now+timedelta(seconds=180)
            job.save()

            return Response({"id": str(job.id), "lease": str(job.lease), "lease_expires_at": job.lease_expires_at, "owner": job.owner_identity, "editor": str(job.editor_session), "language": job.language, "source": job.source, "arguments": job.arguments, "rows": job.rows, "cols": job.cols})


class WorkerControlView(WorkerAPIView):
    def post(self, request, job_id):
        with transaction.atomic():
            job = self.leased(request, job_id)

            return Response({"stop": job.cancel_requested or job.state not in ACTIVE, "commands": job.commands})


class WorkerReportView(WorkerAPIView):
    def post(self, request, job_id):
        events = request.data.get("events", [])
        offset = request.data.get("offset", 0)
        ack = request.data.get("ack", 0)

        if type(offset) is not int or offset < 0 or type(ack) is not int or ack < 0 or not isinstance(events, list) or len(events) > 4096:
            raise ValidationError({"events": "Invalid worker report."})

        with transaction.atomic():
            job = self.leased(request, job_id)
            total = job.output_bytes

            if ack > job.command_sequence:
                raise ValidationError({"ack": "Unknown input acknowledgement."})

            if offset != len(job.events):
                if offset >= 0 and job.events[offset:offset+len(events)] == events:
                    return Response(status=204)

                raise ExecutionConflict()

            if job.state not in ACTIVE and events:
                raise ExecutionConflict()

            if len(job.events)+len(events) > 4096:
                raise ValidationError({"events": "Execution event limit exceeded."})

            for event in events:
                if job.state not in ACTIVE:
                    raise ExecutionConflict()

                if not isinstance(event, dict) or event.get("type") not in ("diagnostics", "output", "running", "resize", "result") or len(json.dumps(event)) > 16384:
                    raise ValidationError({"events": "Invalid execution event."})

                kind = event["type"]

                if kind in ("diagnostics", "output"):
                    try:
                        total += len(base64.b64decode(event["data"], validate=True))
                    except (KeyError, TypeError, ValueError, binascii.Error):
                        raise ValidationError({"events": "Invalid output bytes."}) from None

                    if total > 65536:
                        raise ValidationError({"events": "Execution output limit exceeded."})
                elif kind == "running":
                    job.phase = "RUNNING"
                    job.runtime_started_at = job.runtime_started_at or timezone.now()
                elif kind == "result":
                    if event.get("outcome") not in OUTCOMES:
                        raise ValidationError({"events": "Unknown execution outcome."})

                    finish(job, event["outcome"], timezone.now())

                job.events.append(event)

            if request.data.get("done") and job.state in ACTIVE:
                finish(job, "INFRASTRUCTURE_ERROR", timezone.now())

            job.output_bytes = total
            job.commands = [command for command in job.commands if command["sequence"] > ack] if job.state in ACTIVE else []
            job.save()

        return Response(status=204)
