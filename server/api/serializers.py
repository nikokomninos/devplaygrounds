import re
from collections.abc import Mapping

from rest_framework import serializers

from api.models import User
from api.avatars import get_avatar_url


class CurrentUserSerializer(serializers.ModelSerializer):
    onboarding_complete = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = (
            "id", "username", "display_name", "bio", "created_at", "updated_at",
            "onboarding_complete",
        )
        read_only_fields = fields

    def get_onboarding_complete(self, user):
        return user.username is not None


class ProfileUpdateSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ("display_name", "bio")

    def to_internal_value(self, data):
        if isinstance(data, Mapping):
            unknown = data.keys() - self.fields.keys()

            if unknown:
                raise serializers.ValidationError({
                    key: "This field cannot be set." for key in sorted(unknown)
                })

        return super().to_internal_value(data)

    def update(self, instance, validated_data):
        for name, value in validated_data.items():
            setattr(instance, name, value)

        if validated_data:
            instance.save(update_fields=[*validated_data, "updated_at"])

        return instance


class OnboardingSerializer(ProfileUpdateSerializer):
    username = serializers.CharField()

    class Meta:
        model = User
        fields = ("username",)

    def validate_username(self, value):
        value = value.lower()

        if not re.fullmatch(r"[a-z0-9_]{3,30}", value):
            raise serializers.ValidationError(
                "Use 3–30 lowercase letters, digits, or underscores."
            )

        if User.objects.filter(username=value).exists():
            raise serializers.ValidationError("This username is unavailable.")

        return value


class PublicProfileSerializer(serializers.ModelSerializer):
    avatar_url = serializers.SerializerMethodField()

    def get_avatar_url(self, user):
        return get_avatar_url(user.clerk_user_id)

    class Meta:
        model = User
        fields = ("username", "display_name", "bio", "created_at", "avatar_url")
        read_only_fields = fields
