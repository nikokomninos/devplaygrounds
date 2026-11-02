from rest_framework.decorators import api_view, permission_classes
from rest_framework.exceptions import NotAuthenticated
from rest_framework.permissions import AllowAny
from rest_framework.request import Request
from rest_framework.response import Response

from api.models import User


@api_view(["GET", "HEAD"])
@permission_classes([AllowAny])
def status(request: Request) -> Response:
    return Response({"status": "Alive"})


@api_view(["GET"])
def me(request: Request) -> Response:
    user = request.user
    if not isinstance(user, User):
        raise NotAuthenticated()
    return Response({"id": user.pk, "clerk_user_id": user.clerk_user_id})
