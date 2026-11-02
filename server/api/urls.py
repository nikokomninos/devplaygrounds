from django.urls import path

from api.views.onboarding import onboarding
from api.views.profiles import me, public_profile
from api.views.status import status

app_name = "api"

urlpatterns = [
    path("auth/onboarding", onboarding, name="onboarding"),
    path("auth/onboarding/", onboarding),
    path("users/<str:username>", public_profile, name="public-profile"),
    path("users/<str:username>/", public_profile),
    path("me", me, name="me"),
    path("me/", me),
    path("", status, name="status"),
]
