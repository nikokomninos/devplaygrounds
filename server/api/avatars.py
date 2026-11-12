from clerk_backend_api import Clerk
from clerk_backend_api.models.clerkbaseerror import ClerkBaseError
from clerk_backend_api.models.sdkerror import SDKError
from django.conf import settings
from django.core.cache import cache
from httpx import HTTPError


def get_avatar_url(clerk_user_id):
    if not settings.CLERK_SECRET_KEY:
        return None

    key = f"clerk-avatar:{clerk_user_id}"
    cached = cache.get(key)

    if cached is not None:
        return cached or None

    try:
        with Clerk(bearer_auth=settings.CLERK_SECRET_KEY) as clerk:
            user = clerk.users.get(user_id=clerk_user_id, timeout_ms=2000, retries=None)

        url = user.image_url if user.has_image else None
    except (ClerkBaseError, SDKError, HTTPError):
        return None

    # shortcut: one-minute local cache; use webhooks if instant cross-user updates are needed.
    cache.set(key, url or "", timeout=60)

    return url
