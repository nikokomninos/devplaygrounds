from api.languages import LANGUAGES, supported_language_keys
import re
from collections.abc import Mapping

from rest_framework import serializers

from api.models import Playground
from api.arguments import parse_arguments


def validate_published_content(content):
    """Published examples must remain complete on publication and live saves."""
    messages = {
        "title": "Enter a title before publishing.",
        "description": "Enter a description before publishing.",
        "source": "Add source code before publishing.",
        "markdown": "Add documentation before publishing.",
    }
    errors = {
        field: message for field, message in messages.items() if not content[field].strip()
    }

    if errors:
        raise serializers.ValidationError(errors)


class TextField(serializers.CharField):
    def to_internal_value(self, data):
        if not isinstance(data, str):
            self.fail("invalid")

        return super().to_internal_value(data)


class UTF8TextField(TextField):
    def __init__(self, *, max_bytes, **kwargs):
        self.max_bytes = max_bytes
        super().__init__(**kwargs)

    def run_validators(self, value):
        super().run_validators(value)

        if len(value.encode("utf-8")) > self.max_bytes:
            raise serializers.ValidationError(
                f"Use at most {self.max_bytes} UTF-8 bytes."
            )


class PlaygroundContentSerializer(serializers.Serializer):
    def get_fields(self):
        fields = super().get_fields()
        fields["language"].choices = supported_language_keys()

        return fields

    title = TextField(max_length=120, allow_blank=True)
    description = TextField(max_length=500, allow_blank=True)
    language = serializers.ChoiceField(choices=Playground.Language.choices)
    markdown = TextField(
        max_length=50_000, allow_blank=True, trim_whitespace=False
    )
    source = UTF8TextField(max_bytes=65_536, allow_blank=True, trim_whitespace=False)
    arguments = UTF8TextField(max_bytes=4096, allow_blank=True, trim_whitespace=False)
    tags = serializers.ListField(child=TextField())

    def validate_arguments(self, value):
        try:
            parse_arguments(value)
        except ValueError as error:
            raise serializers.ValidationError(str(error)) from error

        return value

    def to_internal_value(self, data):
        if isinstance(data, Mapping):
            unknown = data.keys() - self.fields.keys()

            if unknown:
                raise serializers.ValidationError({
                    key: "This field cannot be set." for key in sorted(unknown)
                })

        return super().to_internal_value(data)

    def validate_tags(self, values):
        tags = sorted({re.sub(r"\s+", "_", value.strip().lower()) for value in values})

        if any(not re.fullmatch(r"[a-z0-9_-]{2,30}", tag) for tag in tags):
            raise serializers.ValidationError(
                "Use 2–30 letters, digits, underscores, or hyphens per tag."
            )

        if len(tags) > 5:
            raise serializers.ValidationError("Use at most five distinct tags.")

        return tags


class PlaygroundCreateSerializer(PlaygroundContentSerializer):
    request_id = serializers.UUIDField()

    def get_fields(self):
        fields = super().get_fields()

        for name, field in fields.items():
            if name != "request_id":
                field.required = False

        return fields


class PlaygroundSerializer(serializers.ModelSerializer):
    language_label = serializers.SerializerMethodField()

    def get_language_label(self, playground):
        return LANGUAGES.get(playground.language, {}).get("label", playground.language)

    tags = serializers.SerializerMethodField()

    def get_tags(self, playground):
        return sorted(tag.name for tag in playground.tags.all())

    class Meta:
        model = Playground
        fields = (
            "id", "title", "description", "language", "language_label", "markdown", "source", "arguments",
            "tags", "status", "version", "public_version", "created_at", "updated_at", "published_at",
        )
        read_only_fields = fields


class PlaygroundUpdateSerializer(PlaygroundContentSerializer):
    version = serializers.IntegerField(min_value=1)


class PlaygroundDeleteSerializer(serializers.Serializer):
    version = serializers.IntegerField(min_value=1)


class PlaygroundListQuerySerializer(serializers.Serializer):
    page = serializers.IntegerField(min_value=0, max_value=2_147_483_647, default=0)
    size = serializers.ChoiceField(choices=[10, 25, 50], default=10)
    status = serializers.ChoiceField(choices=Playground.Status.choices, required=False)


class DashboardListQuerySerializer(PlaygroundListQuerySerializer):
    sort = serializers.ChoiceField(choices=["updated", "created", "published", "title"], default="updated")
    order = serializers.ChoiceField(choices=["asc", "desc"], default="desc")
    language = serializers.ChoiceField(choices=LANGUAGES, required=False)


class PlaygroundSummarySerializer(PlaygroundSerializer):
    source_preview = serializers.SerializerMethodField()

    def get_source_preview(self, playground):
        lines = "".join(playground.source.splitlines(keepends=True)[:6])

        return lines.encode("utf-8")[:1024].decode("utf-8", errors="ignore")

    class Meta:
        model = Playground
        fields = (
            "id", "title", "description", "language", "tags", "status", "updated_at", "version", "source_preview",
        )
        read_only_fields = fields
