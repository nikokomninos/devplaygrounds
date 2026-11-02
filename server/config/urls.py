from django.urls import path

from api.views import me, onboarding, public_profile, status


urlpatterns = [
    path("api/auth/onboarding", onboarding),
    path("api/auth/onboarding/", onboarding),
    path("api/users/<str:username>", public_profile),
    path("api/users/<str:username>/", public_profile),
    path("api/me", me),
    path("api/me/", me),
    path("api", status),
    path("api/", status),
]
