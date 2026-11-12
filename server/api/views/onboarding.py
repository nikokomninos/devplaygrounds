from django.db import IntegrityError, transaction
from django.views.decorators.cache import never_cache
from rest_framework.decorators import api_view
from rest_framework.exceptions import NotAuthenticated, ValidationError
from rest_framework.request import Request
from rest_framework.response import Response

from api.models import User
from api.serializers import CurrentUserSerializer, OnboardingSerializer


@never_cache
@api_view(["POST"])
def onboarding(request: Request) -> Response:
    if not isinstance(request.user, User):
        raise NotAuthenticated()

    try:
        with transaction.atomic():
            user = User.objects.select_for_update().get(pk=request.user.pk)

            if user.username is not None:
                raise ValidationError({"username": "Onboarding is already complete."})

            serializer = OnboardingSerializer(user, data=request.data)
            serializer.is_valid(raise_exception=True)
            serializer.save()
    except IntegrityError:
        raise ValidationError({"username": "This username is unavailable."}) from None

    return Response(CurrentUserSerializer(user).data)


