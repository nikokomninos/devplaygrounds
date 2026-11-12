from concurrent.futures import ThreadPoolExecutor
from threading import Barrier
from django.db import connections
from django.test import TransactionTestCase
from rest_framework.test import APIClient
from api.models import User


class ConcurrentOnboardingTests(TransactionTestCase):
    def submit_together(self, submissions):
        barrier = Barrier(2)

        def submit(values):
            user_id, username = values

            try:
                client = APIClient()
                client.force_authenticate(user=User.objects.get(pk=user_id))
                barrier.wait(timeout=10)

                return client.post(
                    "/api/auth/onboarding", {"username": username}, format="json"
                ).status_code
            finally:
                connections.close_all()

        with ThreadPoolExecutor(max_workers=2) as executor:
            return sorted(executor.map(submit, submissions))

    def test_same_user_cannot_claim_two_usernames(self):
        user = User.objects.create(clerk_user_id="concurrent_user")
        self.assertEqual(self.submit_together([(user.pk, "alice"), (user.pk, "bob")]), [200, 400])
        user.refresh_from_db()
        self.assertIn(user.username, ("alice", "bob"))

    def test_two_users_cannot_claim_same_username(self):
        first = User.objects.create(clerk_user_id="first")
        second = User.objects.create(clerk_user_id="second")
        self.assertEqual(self.submit_together([(first.pk, "alice"), (second.pk, "ALICE")]), [200, 400])
        self.assertEqual(User.objects.filter(username="alice").count(), 1)
