FROM python:3.14-slim-bookworm AS development

COPY --from=ghcr.io/astral-sh/uv:0.13.9 /uv /usr/local/bin/uv

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    UV_PROJECT_ENVIRONMENT=/opt/venv \
    PATH="/opt/venv/bin:$PATH"

WORKDIR /app

COPY pyproject.toml uv.lock ./
RUN uv sync --locked --no-cache --no-install-project

COPY . .

EXPOSE 8080

CMD ["uvicorn", "config.asgi:application", "--host", "0.0.0.0", "--port", "8080", "--reload", "--ws", "websockets-sansio", "--ws-max-size", "16384", "--no-proxy-headers"]

FROM development AS production

RUN uv sync --locked --no-cache --no-install-project --no-dev

ENV DJANGO_DEBUG=false

USER 10001:10001

CMD ["uvicorn", "config.asgi:application", "--host", "0.0.0.0", "--port", "8080", "--ws", "websockets-sansio", "--ws-max-size", "16384", "--no-proxy-headers"]
