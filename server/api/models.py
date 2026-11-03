import uuid

from django.db import models
from django.utils import timezone


class User(models.Model):
    clerk_user_id = models.CharField(max_length=255, unique=True)
    username = models.CharField(max_length=30, unique=True, null=True, blank=True)
    display_name = models.CharField(max_length=80, blank=True, default="")
    bio = models.TextField(max_length=500, blank=True, default="")
    created_at = models.DateTimeField(default=timezone.now, editable=False)
    updated_at = models.DateTimeField(auto_now=True)

    @property
    def is_authenticated(self):
        return True


class Tag(models.Model):
    name = models.CharField(max_length=30, unique=True)


class Playground(models.Model):
    class Language(models.TextChoices):
        CPP = "cpp", "C++23"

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
    stdin = models.TextField(blank=True, default="")
    tags = models.ManyToManyField(Tag, blank=True, related_name="playgrounds")
    status = models.CharField(
        max_length=10, choices=Status.choices, default=Status.DRAFT, editable=False
    )
    version = models.PositiveIntegerField(default=1, editable=False)
    created_at = models.DateTimeField(default=timezone.now, editable=False)
    updated_at = models.DateTimeField(auto_now=True)
    published_at = models.DateTimeField(null=True, blank=True, editable=False)

    class Meta:
        ordering = ["-updated_at", "-id"]
        indexes = [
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
