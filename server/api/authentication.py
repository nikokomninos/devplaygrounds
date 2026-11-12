"""Verifies Clerk session tokens and resolves the corresponding local user."""

from dataclasses import dataclass

from clerk_backend_api.security import AuthenticateRequestOptions, authenticate_request
from django.conf import settings
from django.core.exceptions import ImproperlyConfigured
from rest_framework.authentication import BaseAuthentication, get_authorization_header
from rest_framework.exceptions import AuthenticationFailed

from api.models import User


@dataclass(frozen=True)
class _ClerkRequest:
    headers: dict[str, str]


class ClerkAuthentication(BaseAuthentication):
    def authenticate(self, request):
        header = get_authorization_header(request).split()

        if not header:
            return None

        if len(header) != 2 or header[0].lower() != b"bearer":
            raise AuthenticationFailed("Expected a Bearer token.")

        if not settings.CLERK_SECRET_KEY and not settings.CLERK_JWT_KEY:
            raise ImproperlyConfigured("Configure Clerk token verification.")

        if not settings.CLERK_AUTHORIZED_PARTIES:
            raise ImproperlyConfigured("Configure CLERK_AUTHORIZED_PARTIES.")

        state = authenticate_request(
            _ClerkRequest(
                headers={"Authorization": f"Bearer {header[1].decode('latin-1')}"}
            ),
            AuthenticateRequestOptions(
                secret_key=settings.CLERK_SECRET_KEY or None,
                jwt_key=settings.CLERK_JWT_KEY or None,
                authorized_parties=settings.CLERK_AUTHORIZED_PARTIES,
                accepts_token=["session_token"],
            ),
        )

        if not state.is_signed_in:
            raise AuthenticationFailed("Invalid or expired session token.")

        subject = (state.payload or {}).get("sub")

        if not isinstance(subject, str) or not subject or len(subject) > 255:
            raise AuthenticationFailed("Invalid session identity.")

        user, _ = User.objects.get_or_create(clerk_user_id=subject)

        return user, state.payload

    def authenticate_header(self, request):
        return "Bearer"
