from django.urls import path

from api.views.discovery import DiscoveryView, DiscoveryTagsView
from api.views.onboarding import onboarding
from api.views.profiles import me, public_profile
from api.views.status import status
from api.views.executions import ExecutionIdentityView, ExecutionSubmitView, ExecutionDetailView, ExecutionEventsView, ExecutionTerminalTicketView
from api.views.playgrounds import (
    LanguageView, PlaygroundCreateView, PlaygroundDetailView, PlaygroundListView, PlaygroundMutationView,
    PlaygroundPublicationView, PublicPlaygroundListView,
)

app_name = "api"

urlpatterns = [
    path("discovery", DiscoveryView.as_view()),
    path("discovery/tags", DiscoveryTagsView.as_view()),
    path("executions", ExecutionSubmitView.as_view()),
    path("executions/identity", ExecutionIdentityView.as_view()),
    path("executions/<uuid:job_id>", ExecutionDetailView.as_view()),
    path("executions/<uuid:job_id>/events", ExecutionEventsView.as_view()),
    path("executions/<uuid:job_id>/terminal-ticket", ExecutionTerminalTicketView.as_view()),
    path("languages", LanguageView.as_view(), name="languages"),
    path("languages/", LanguageView.as_view()),
    path("playgrounds", PlaygroundCreateView.as_view(), name="playground-create"),
    path("playgrounds/", PlaygroundCreateView.as_view()),
    path("me/playgrounds", PlaygroundListView.as_view(), name="playground-list"),
    path("me/playgrounds/", PlaygroundListView.as_view()),
    path("me/playgrounds/<str:playground_id>", PlaygroundDetailView.as_view(), name="playground-detail"),
    path("me/playgrounds/<str:playground_id>/", PlaygroundDetailView.as_view()),
    path("playgrounds/<str:playground_id>", PlaygroundMutationView.as_view(), name="playground-mutate"),
    path("playgrounds/<str:playground_id>/", PlaygroundMutationView.as_view()),
    path("playgrounds/<str:playground_id>/publish", PlaygroundPublicationView.as_view()),
    path("playgrounds/<str:playground_id>/publish/", PlaygroundPublicationView.as_view()),
    path("playgrounds/<str:playground_id>/unpublish", PlaygroundPublicationView.as_view(publish=False)),
    path("playgrounds/<str:playground_id>/unpublish/", PlaygroundPublicationView.as_view(publish=False)),
    path("users/<str:username>/playgrounds", PublicPlaygroundListView.as_view()),
    path("users/<str:username>/playgrounds/", PublicPlaygroundListView.as_view()),
    path("auth/onboarding", onboarding, name="onboarding"),
    path("auth/onboarding/", onboarding),
    path("users/<str:username>", public_profile, name="public-profile"),
    path("users/<str:username>/", public_profile),
    path("me", me, name="me"),
    path("me/", me),
    path("", status, name="status"),
]
