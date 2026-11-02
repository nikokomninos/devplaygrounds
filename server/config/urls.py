from django.urls import path

from api.views import me, status


urlpatterns = [
    path("api/me", me),
    path("api/me/", me),
    path("api", status),
    path("api/", status),
]
