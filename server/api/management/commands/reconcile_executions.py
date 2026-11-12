"""Expires abandoned execution jobs even when browsers and workers are offline."""

import time

from django.core.management.base import BaseCommand
from django.db import close_old_connections, transaction
from django.utils import timezone

from api.models import ExecutionJob
from api.views.executions import ACTIVE, recover


class Command(BaseCommand):
    help = "Reconcile execution deadlines once, or every second with --watch."

    def add_arguments(self, parser):
        parser.add_argument("--watch", action="store_true")

    def handle(self, *args, **options):
        while True:
            close_old_connections()

            with transaction.atomic():
                now = timezone.now()

                for job in ExecutionJob.objects.select_for_update().filter(state__in=ACTIVE):
                    recover(job, now)
                    job.save()

            if not options["watch"]:
                return

            time.sleep(1)
