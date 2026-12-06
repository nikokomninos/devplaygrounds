import uuid

from django.contrib.postgres.indexes import GinIndex, OpClass
from django.db import models
from django.db.models.functions import Upper
from django.utils import timezone


class User(models.Model):
    clerk_user_id = models.CharField(max_length=255, unique=True)
    username = models.CharField(max_length=30, unique=True, null=True, blank=True)
    display_name = models.CharField(max_length=80, blank=True, default="")
    bio = models.TextField(max_length=500, blank=True, default="")
    created_at = models.DateTimeField(default=timezone.now, editable=False)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        indexes = [
            GinIndex(OpClass(Upper("username"), name="gin_trgm_ops"), name="user_username_search"),
            GinIndex(OpClass(Upper("display_name"), name="gin_trgm_ops"), name="user_display_search"),
        ]

    @property
    def is_authenticated(self):
        return True


class Tag(models.Model):
    name = models.CharField(max_length=30, unique=True)

    class Meta:
        indexes = [GinIndex(OpClass(Upper("name"), name="gin_trgm_ops"), name="tag_name_search")]


class Playground(models.Model):
    class Language(models.TextChoices):
        CPP = "cpp", "C++23"
        PYTHON = "python", "Python 3.14"
        JAVASCRIPT = "javascript", "JavaScript (Node.js 26)"

    class Status(models.TextChoices):
        DRAFT = "DRAFT", "Draft"
        PUBLISHED = "PUBLISHED", "Published"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    author = models.ForeignKey(
        User, on_delete=models.CASCADE, related_name="playgrounds"
    )
    title = models.CharField(max_length=120, blank=True, default="")
    description = models.CharField(max_length=500, blank=True, default="")
    language = models.CharField(
        max_length=20, choices=Language.choices, default=Language.CPP
    )
    markdown = models.TextField(max_length=50_000, blank=True, default="")
    source = models.TextField(blank=True, default="")
    arguments = models.TextField(blank=True, default="")
    tags = models.ManyToManyField(Tag, blank=True, related_name="playgrounds")
    status = models.CharField(
        max_length=10, choices=Status.choices, default=Status.DRAFT, editable=False
    )
    version = models.PositiveIntegerField(default=1, editable=False)
    public_version = models.PositiveIntegerField(null=True, editable=False)
    created_at = models.DateTimeField(default=timezone.now, editable=False)
    updated_at = models.DateTimeField(auto_now=True)
    published_at = models.DateTimeField(null=True, blank=True, editable=False)

    class Meta:
        ordering = ["-updated_at", "-id"]
        indexes = [
            GinIndex(OpClass(Upper("title"), name="gin_trgm_ops"), name="playground_title_search"),
            GinIndex(OpClass(Upper("description"), name="gin_trgm_ops"), name="playground_desc_search"),
            GinIndex(OpClass(Upper("markdown"), name="gin_trgm_ops"), name="playground_docs_search"),
            GinIndex(OpClass(Upper("source"), name="gin_trgm_ops"), name="playground_source_search"),
            models.Index(fields=["status", "-published_at", "-id"], name="playground_publication_order"),
            models.Index(fields=["status", "-updated_at", "-id"], name="playground_public_update"),
            models.Index(
                fields=["author", "-updated_at", "-id"], name="playground_author_updated"
            ),
        ]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(version__gte=1), name="playground_version_positive"
            ),
            models.CheckConstraint(
                condition=models.Q(status__in=["DRAFT", "PUBLISHED"]),
                name="playground_status_valid",
            ),
        ]


class PlaygroundCreationRequest(models.Model):
    author = models.ForeignKey(
        User, on_delete=models.CASCADE, related_name="playground_creation_requests"
    )
    request_id = models.UUIDField()
    # Keep the request after deletion so a retry cannot recreate the playground.
    playground = models.OneToOneField(
        Playground, on_delete=models.SET_NULL, null=True, related_name="creation_request"
    )

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["author", "request_id"], name="playground_creation_request_unique"
            ),
        ]


class ExecutionQueue(models.Model):
    """Serializes admission and claims so global capacity checks cannot race."""

    id = models.PositiveSmallIntegerField(primary_key=True, default=1)


class ExecutionJob(models.Model):
    """Owns an immutable snapshot and the bounded, requester-private session state."""

    class State(models.TextChoices):
        QUEUED = "QUEUED"
        RUNNING = "RUNNING"
        COMPLETED = "COMPLETED"
        FAILED = "FAILED"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    requester = models.ForeignKey(
        User, null=True, blank=True, on_delete=models.CASCADE, related_name="executions"
    )
    anonymous_visitor = models.UUIDField(null=True, blank=True)
    editor_session = models.UUIDField()
    playground = models.ForeignKey(Playground, null=True, blank=True, on_delete=models.SET_NULL)
    language = models.CharField(max_length=20, choices=Playground.Language.choices, default="cpp")
    source = models.TextField()
    arguments = models.JSONField(default=list)
    rows = models.PositiveSmallIntegerField(default=24)
    cols = models.PositiveSmallIntegerField(default=80)
    peer_ip = models.GenericIPAddressField()
    state = models.CharField(max_length=12, choices=State.choices, default=State.QUEUED)
    outcome = models.CharField(max_length=32, blank=True, default="")
    phase = models.CharField(max_length=12, blank=True, default="")
    events = models.JSONField(default=list)
    output_bytes = models.PositiveIntegerField(default=0)
    commands = models.JSONField(default=list)
    command_sequence = models.PositiveIntegerField(default=0)
    input_bytes = models.PositiveIntegerField(default=0)
    cancel_requested = models.BooleanField(default=False)
    lease = models.UUIDField(null=True, editable=False)
    lease_expires_at = models.DateTimeField(null=True)
    created_at = models.DateTimeField(default=timezone.now, editable=False)
    started_at = models.DateTimeField(null=True)
    runtime_started_at = models.DateTimeField(null=True)
    finished_at = models.DateTimeField(null=True)
    last_seen_at = models.DateTimeField(default=timezone.now)
    toolchain = models.CharField(max_length=64, default="gcc-14.2.0-c++23-linux-arm64")

    @property
    def owner_identity(self):
        if self.requester_id is not None:
            return str(self.requester_id)

        return f"anon:{self.anonymous_visitor}"

    class Meta:
        indexes = [models.Index(fields=["state", "created_at"], name="execution_queue_order")]
        constraints = [models.UniqueConstraint(
            fields=["requester"], condition=models.Q(state__in=["QUEUED", "RUNNING"]),
            name="execution_one_outstanding",
        ), models.UniqueConstraint(
            fields=["anonymous_visitor"], condition=models.Q(state__in=["QUEUED", "RUNNING"]),
            name="execution_one_anonymous_outstanding",
        ), models.CheckConstraint(
            condition=(
                models.Q(requester__isnull=False, anonymous_visitor__isnull=True)
                | models.Q(requester__isnull=True, anonymous_visitor__isnull=False)
            ),
            name="execution_requester_identity",
        )]
