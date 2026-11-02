from django.db import models
from django.utils import timezone


class User(models.Model):
    clerk_user_id = models.CharField(max_length=255, unique=True)
    username = models.CharField(max_length=30, unique=True, null=True, blank=True)
    display_name = models.CharField(max_length=80, blank=True, default="")
    bio = models.TextField(max_length=500, blank=True, default="")
    created_at = models.DateTimeField(default=timezone.now, editable=False)
    updated_at = models.DateTimeField(auto_now=True)

    @property
    def is_authenticated(self):
        return True
