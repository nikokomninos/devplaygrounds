"""Handles private authoring, publication, and version-checked mutations."""
from api.languages import LANGUAGES, supported_language_keys

from http import HTTPStatus
from uuid import UUID

from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.utils.decorators import method_decorator
from django.views.decorators.cache import never_cache
from rest_framework.exceptions import APIException, NotFound, PermissionDenied, ValidationError
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from api.models import Playground, PlaygroundCreationRequest, Tag, User
from api.playground_serializers import (
    PlaygroundCreateSerializer,
    PlaygroundDeleteSerializer,
    PlaygroundListQuerySerializer,
    DashboardListQuerySerializer,
    PlaygroundSerializer,
    PlaygroundSummarySerializer,
    PlaygroundUpdateSerializer,
    validate_published_content,
)


def save_content(playground, content):
    """Saves editable fields and attaches the shared, normalized tags."""
    tags = content.pop("tags", [])

    for field, value in content.items():
        setattr(playground, field, value)

    playground.save()
    playground.tags.set([Tag.objects.get_or_create(name=name)[0] for name in tags])


def get_playground(user, playground_id):
    """Locks an author-owned playground within the caller's transaction."""

    try:
        identifier = UUID(playground_id)
    except ValueError:
        raise NotFound() from None

    queryset = Playground.objects.select_for_update().prefetch_related("tags")

    return get_object_or_404(queryset, pk=identifier, author=user)


class VersionConflict(APIException):
    status_code = 409
    default_detail = "This playground changed. Reload its saved version before trying again."
    default_code = "version_conflict"


class PlaygroundDeleted(APIException):
    status_code = 410
    default_detail = "This draft was deleted. Start a new playground to create another."
    default_code = "playground_deleted"


class PlaygroundLimit(APIException):
    status_code = 409
    default_detail = "Your account has 100 playgrounds. Delete one before creating another."
    default_code = "playground_limit"


@method_decorator(never_cache, name="dispatch")
class ProblemAPIView(APIView):
    def handle_exception(self, exc):
        response = super().handle_exception(exc)
        details = response.data
        code = getattr(exc, "get_codes", lambda: None)()
        response.data = {
            "type": "about:blank",
            "title": HTTPStatus(response.status_code).phrase,
            "status": response.status_code,
            "detail": details.get("detail", "Check the submitted fields."),
            "code": code if isinstance(code, str) else (
                "validation_error" if isinstance(exc, ValidationError)
                else HTTPStatus(response.status_code).name.lower()
            ),
        }

        if isinstance(exc, ValidationError):
            response.data["errors"] = details

        response.content_type = "application/problem+json"

        return response


class PlaygroundAPIView(ProblemAPIView):
    def check_permissions(self, request):
        super().check_permissions(request)

        if not request.user.username:
            raise PermissionDenied(
                "Complete onboarding before managing playgrounds.",
                code="onboarding_required",
            )


class LanguageView(ProblemAPIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request):
        return Response([LANGUAGES[key] for key in supported_language_keys()])


class PlaygroundCreateView(PlaygroundAPIView):
    def post(self, request):
        serializer = PlaygroundCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        content = dict(serializer.validated_data)
        request_id = content.pop("request_id")

        with transaction.atomic():
            # Lock the author so creation retries and the account limit cannot race.
            author = User.objects.select_for_update().get(pk=request.user.pk)
            creation = PlaygroundCreationRequest.objects.filter(
                author=author, request_id=request_id
            ).first()

            if creation:
                playground = Playground.objects.select_for_update().filter(
                    pk=creation.playground_id, author=author
                ).first()

                if playground is None:
                    raise PlaygroundDeleted()

                return Response(PlaygroundSerializer(playground).data)

            if author.playgrounds.count() >= 100:
                raise PlaygroundLimit()

            playground = Playground(author=author)
            save_content(playground, content)
            PlaygroundCreationRequest.objects.create(
                author=author, request_id=request_id, playground=playground
            )

            return Response(PlaygroundSerializer(playground).data, status=201)


class PlaygroundListView(PlaygroundAPIView):
    def get(self, request):
        serializer = DashboardListQuerySerializer(data=request.query_params)
        serializer.is_valid(raise_exception=True)
        params = serializer.validated_data
        queryset = Playground.objects.filter(author=request.user).prefetch_related("tags")

        if "status" in params:
            queryset = queryset.filter(status=params["status"])

        if "language" in params:
            queryset = queryset.filter(language=params["language"])

        field = {"updated": "updated_at", "created": "created_at", "published": "published_at", "title": "title"}[params["sort"]]
        prefix = "-" if params["order"] == "desc" else ""
        queryset = queryset.order_by(f"{prefix}{field}", f"{prefix}id")

        start = params["page"] * params["size"]

        return Response({
            "items": PlaygroundSummarySerializer(queryset[start:start + params["size"]], many=True).data,
            "page": params["page"],
            "size": params["size"],
            "totalElements": queryset.count(),
        })


class PlaygroundDetailView(PlaygroundAPIView):
    def get(self, request, playground_id):
        with transaction.atomic():
            playground = get_playground(request.user, playground_id)

            return Response(PlaygroundSerializer(playground).data)


class PlaygroundMutationView(PlaygroundAPIView):
    def get_authenticators(self):
        if self.request.method == "GET":
            return []

        return super().get_authenticators()

    def check_permissions(self, request):
        if request.method != "GET":
            super().check_permissions(request)

    def get(self, request, playground_id):
        try:
            identifier = UUID(playground_id)
        except ValueError:
            raise NotFound() from None

        playground = get_object_or_404(
            Playground.objects.select_related("author").prefetch_related("tags"),
            pk=identifier, status=Playground.Status.PUBLISHED,
        )
        content = PlaygroundSerializer(playground).data
        content["author"] = {
            "username": playground.author.username,
            "display_name": playground.author.display_name,
        }

        return Response(content)

    def put(self, request, playground_id):
        with transaction.atomic():
            playground = get_playground(request.user, playground_id)
            serializer = PlaygroundUpdateSerializer(data=request.data)
            serializer.is_valid(raise_exception=True)
            content = dict(serializer.validated_data)

            # The locked version prevents overwriting changes saved in another tab.
            if content.pop("version") != playground.version:
                raise VersionConflict()

            if content["language"] != playground.language:
                raise ValidationError({"language": "Language cannot be changed after saving."})

            if playground.status == Playground.Status.PUBLISHED:
                validate_published_content(content)

                saved_content = {
                    field: getattr(playground, field) for field in content if field != "tags"
                }
                saved_content["tags"] = sorted(tag.name for tag in playground.tags.all())

                if content != saved_content:
                    playground.public_version += 1

            playground.version += 1
            save_content(playground, content)

            return Response(PlaygroundSerializer(playground).data)

    def delete(self, request, playground_id):
        with transaction.atomic():
            playground = get_playground(request.user, playground_id)
            serializer = PlaygroundDeleteSerializer(data=request.query_params)
            serializer.is_valid(raise_exception=True)

            if serializer.validated_data["version"] != playground.version:
                raise VersionConflict()

            playground.delete()

        return Response(status=204)


class PlaygroundPublicationView(PlaygroundAPIView):
    """Changes saved content visibility without saving editor changes."""

    publish = True

    def post(self, request, playground_id):
        with transaction.atomic():
            playground = get_playground(request.user, playground_id)
            serializer = PlaygroundDeleteSerializer(data=request.data)
            serializer.is_valid(raise_exception=True)

            if serializer.validated_data["version"] != playground.version:
                raise VersionConflict()

            status = Playground.Status.PUBLISHED if self.publish else Playground.Status.DRAFT

            if self.publish:
                validate_published_content({
                    field: getattr(playground, field)
                    for field in ("title", "description", "source", "markdown")
                })

            if playground.status != status:
                playground.status = status
                playground.public_version = 1 if self.publish else None
                playground.published_at = timezone.now() if self.publish else None
                playground.version += 1
                playground.save()

            return Response(PlaygroundSerializer(playground).data)


class PublicPlaygroundListView(ProblemAPIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request, username):
        author = get_object_or_404(User, username=username.lower())
        serializer = PlaygroundListQuerySerializer(data=request.query_params)
        serializer.is_valid(raise_exception=True)
        params = serializer.validated_data
        queryset = Playground.objects.filter(
            author=author, status=Playground.Status.PUBLISHED,
        ).prefetch_related("tags").order_by("-published_at", "-id")
        start = params["page"] * params["size"]

        return Response({
            "items": PlaygroundSummarySerializer(queryset[start:start + params["size"]], many=True).data,
            "page": params["page"],
            "size": params["size"],
            "totalElements": queryset.count(),
        })
