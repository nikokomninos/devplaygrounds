"""Routes HTTP to Django and live terminal sockets to the authenticated relay."""

import os

from django.core.asgi import get_asgi_application


os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
http_application = get_asgi_application()

# Model-backed socket handling must load after Django initializes.
from api.terminal import terminal_socket


async def application(scope, receive, send):
    if scope["type"] == "websocket":
        await terminal_socket(scope, receive, send)

        return

    await http_application(scope, receive, send)
