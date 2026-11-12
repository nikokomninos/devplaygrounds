from django.shortcuts import get_object_or_404
from django.views.decorators.cache import never_cache
from rest_framework.decorators import api_view, authentication_classes, permission_classes
from rest_framework.exceptions import NotAuthenticated
from rest_framework.permissions import AllowAny
from rest_framework.request import Request
from rest_framework.response import Response

from api.models import User
from api.serializers import (
    CurrentUserSerializer,
    ProfileUpdateSerializer,
    PublicProfileSerializer,
)


@never_cache
@api_view(["GET", "PATCH"])
def me(request: Request) -> Response:
    user = request.user

    if not isinstance(user, User):
        raise NotAuthenticated()

    if request.method == "PATCH":
        serializer = ProfileUpdateSerializer(user, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()

    return Response(CurrentUserSerializer(user).data)


@api_view(["GET"])
@authentication_classes([])
@permission_classes([AllowAny])
def public_profile(request: Request, username: str) -> Response:
    user = get_object_or_404(User, username=username.lower())

    return Response(PublicProfileSerializer(user).data)
