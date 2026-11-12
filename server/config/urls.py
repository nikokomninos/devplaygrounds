from django.urls import include, path

from api.views.status import status
from api.views.executions import WorkerClaimView, WorkerControlView, WorkerReportView

urlpatterns = [
    path("internal/worker/jobs/claim", WorkerClaimView.as_view()),
    path("internal/worker/jobs/<uuid:job_id>/control", WorkerControlView.as_view()),
    path("internal/worker/jobs/<uuid:job_id>/report", WorkerReportView.as_view()),
    path("api", status),
    path("api/", include("api.urls")),
]
