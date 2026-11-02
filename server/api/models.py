from django.db import models


class User(models.Model):
    clerk_user_id = models.CharField(max_length=255, unique=True)

    @property
    def is_authenticated(self):
        return True
