from django.urls import include, path

from api.views.status import status

urlpatterns = [
    path("api", status),
    path("api/", include("api.urls")),
]
