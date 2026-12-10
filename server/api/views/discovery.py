"""Searches current published content and public profiles without a second index."""
from api.languages import supported_language_keys

import re

from django.db.models import Case, Count, Exists, IntegerField, OuterRef, Q, Value, When
from rest_framework import serializers
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from api.models import Playground, Tag, User
from api.playground_serializers import PlaygroundListQuerySerializer, PlaygroundSummarySerializer
from api.serializers import PublicProfileSerializer
from api.views.playgrounds import ProblemAPIView


class DiscoveryQuerySerializer(PlaygroundListQuerySerializer):
    def get_fields(self):
        fields = super().get_fields()
        fields["language"].child.choices = supported_language_keys()

        return fields

    q = serializers.CharField(max_length=500, allow_blank=True, default="")
    scope = serializers.ChoiceField(choices=["all", "title", "tags", "users"], default="all")
    order = serializers.ChoiceField(choices=["asc", "desc"], default="desc")
    sort = serializers.ChoiceField(choices=["relevance", "published", "updated"], required=False)
    language = serializers.ListField(child=serializers.ChoiceField(choices=Playground.Language.values), max_length=50, required=False)
    tags = serializers.ListField(child=serializers.RegexField(r"^[a-z0-9_-]{2,30}$"), max_length=50, required=False)


def envelope(queryset, page, size, serialize):
    start = page * size

    return {
        "items": [serialize(item) for item in queryset[start:start + size]],
        "page": page,
        "size": size,
        "totalElements": queryset.count(),
    }


def excerpt(playground, words, scope):
    """Explains matches outside the title, tags, and displayed username."""
    visible = " ".join([
        playground.title, playground.author.username or "",
        *[tag.name for tag in playground.tags.all()],
    ]).lower()
    hidden_words = [word for word in words if word.lower() not in visible]

    if scope != "all" or not hidden_words:
        return None

    pattern = re.compile("|".join(re.escape(word) for word in hidden_words), re.IGNORECASE)

    # Descriptions can be clamped, and author display names are not on global cards.
    for field, text in (
        ("author", playground.author.display_name),
        ("description", playground.description),
        ("documentation", playground.markdown),
        ("source", playground.source),
    ):
        match = pattern.search(text)

        if match:
            start = max(0, match.start() - 50)
            end = min(len(text), match.end() + 100)

            return {
                "field": field,
                "text": ("…" if start else "") + text[start:end] + ("…" if end < len(text) else ""),
            }

    return None


class DiscoveryView(ProblemAPIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request):
        serializer = DiscoveryQuerySerializer(data=request.query_params)
        serializer.is_valid(raise_exception=True)
        params = serializer.validated_data
        words = params["q"].split()
        scope = params["scope"]
        page, size = params["page"], params["size"]
        playgrounds = Playground.objects.filter(status=Playground.Status.PUBLISHED).select_related("author").prefetch_related("tags")
        users = User.objects.exclude(username__isnull=True).exclude(username="").annotate(
            published_playground_count=Count("playgrounds", filter=Q(playgrounds__status=Playground.Status.PUBLISHED)),
        )
        # The query limit bounds words below 1,000, keeping each ranking tier dominant.
        rank = Value(0, output_field=IntegerField())

        for word in words:
            matching_tag = Tag.objects.filter(playgrounds=OuterRef("pk"), name__icontains=word)
            exact_tag = Tag.objects.filter(playgrounds=OuterRef("pk"), name__iexact=word)
            title = Q(title__icontains=word)
            tags = Q(Exists(matching_tag))
            author_description = (
                Q(description__icontains=word)
                | Q(author__username__icontains=word)
                | Q(author__display_name__icontains=word)
            )

            if scope == "title":
                playgrounds = playgrounds.filter(title)
                exact = Q(title__iexact=word)
                partial = title
            elif scope == "tags":
                playgrounds = playgrounds.filter(tags)
                exact = Q(Exists(exact_tag))
                partial = tags
            else:
                # Separate indexed candidates avoid a cross-table OR scanning every source.
                candidates = Playground.objects.filter(status=Playground.Status.PUBLISHED).order_by()
                fields = ("title", "description", "markdown", "source", "author__username", "author__display_name", "tags__name")
                matches = [candidates.filter(**{f"{field}__icontains": word}).values("pk") for field in fields]
                playgrounds = playgrounds.filter(pk__in=matches[0].union(*matches[1:], all=True))
                exact = Q(title__iexact=word) | Q(Exists(exact_tag))
                partial = title | tags

            rank = rank + Case(
                When(exact, then=Value(1_000_000)), When(partial, then=Value(1_000)),
                When(author_description, then=Value(1)), default=Value(0), output_field=IntegerField(),
            )
            users = users.filter(Q(username__icontains=word) | Q(display_name__icontains=word))

        if params.get("language"):
            playgrounds = playgrounds.filter(language__in=set(params["language"]))

        for tag in params.get("tags", []):
            playgrounds = playgrounds.filter(Exists(Tag.objects.filter(playgrounds=OuterRef("pk"), name=tag)))

        sort = params.get("sort", "relevance" if words else "published")
        prefix = "-" if sort == "relevance" or params["order"] == "desc" else ""

        if sort == "relevance" and words:
            exact_query_tag = Exists(Tag.objects.filter(playgrounds=OuterRef("pk"), name__iexact=params["q"]))
            if scope == "title":
                exact_query = Q(title__iexact=params["q"])
            elif scope == "tags":
                exact_query = Q(exact_query_tag)
            else:
                exact_query = Q(title__iexact=params["q"]) | Q(exact_query_tag)

            rank = Case(When(exact_query, then=Value(1_000_000_000)), default=Value(0), output_field=IntegerField()) + rank
            playgrounds = playgrounds.annotate(search_rank=rank).order_by(f"{prefix}search_rank", f"{prefix}published_at", f"{prefix}id")
        else:
            playgrounds = playgrounds.order_by(f"{prefix}updated_at" if sort == "updated" else f"{prefix}published_at", f"{prefix}id")

        users = users.annotate(search_rank=Case(
            When(username__iexact=params["q"], then=Value(0)),
            When(display_name__iexact=params["q"], then=Value(1)), default=Value(2), output_field=IntegerField(),
        )).order_by("search_rank", "username")

        def serialize_playground(playground):
            content = dict(PlaygroundSummarySerializer(playground).data)
            profile = PublicProfileSerializer(playground.author).data
            content.update({
                "author": {key: profile[key] for key in ("username", "display_name", "avatar_url")},
                "published_at": playground.published_at,
                "match": excerpt(playground, words, scope),
            })

            return content

        def serialize_user(person):
            return {**PublicProfileSerializer(person).data, "published_playground_count": person.published_playground_count}

        return Response({
            "playgrounds": envelope(playgrounds.none() if scope == "users" and words else playgrounds, page, size, serialize_playground),
            "users": envelope(users if words and scope in ("all", "users") else users.none(), page if scope == "users" else 0, size if scope == "users" else 5, serialize_user),
        })


class DiscoveryTagsView(ProblemAPIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request):
        query = serializers.CharField(max_length=500, allow_blank=True).run_validation(request.query_params.get("q", ""))
        tags = Tag.objects.filter(playgrounds__status=Playground.Status.PUBLISHED, name__icontains=query).order_by("name").values_list("name", flat=True).distinct()

        return Response(list(tags))
