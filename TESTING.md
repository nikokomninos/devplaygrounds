# Tests

Run commands from the repository root unless noted.

## Frontend

From `client/`:

```sh
pnpm install --frozen-lockfile
pnpm test                 # Vitest: utilities and component interactions
pnpm test:watch           # Vitest watch mode
pnpm exec playwright install chromium
pnpm test:e2e            # Playwright against the running local Docker stack
pnpm test:all            # Both suites
pnpm exec tsc --noEmit
pnpm lint
```

Start the local stack with `docker compose -f docker-compose.dev.yml up -d` before browser tests. Tests default to `http://localhost:3000`; keep the frontend's API_URL pointed at this stack. Public-profile fixtures create unique temporary users through the local backend container and delete them afterward. Run these against the development database only.

- `client/tests/unit/`: TypeScript utilities and server helpers; mock network/framework boundaries.
- `client/tests/components/`: React Testing Library and user-event; keep real React hooks and verify user-visible behavior.
- `client/tests/e2e/`: Playwright; exercise Next.js server rendering and navigation in Chromium.
- `client/tests/fixtures/`: shared data. `tests/setup.ts` handles DOM assertions and cleanup.

Async Server Components are covered through Playwright rather than manually invoking their internal component trees. Keep `.test.ts(x)` for Vitest and `.spec.ts` for Playwright; the runners discover separate directories.

### Authenticated browser regression

Use a disposable, already-onboarded Clerk development account. Capture its session locally:

```sh
cd client
mkdir -p tests/.auth
pnpm exec playwright codegen --save-storage=tests/.auth/user.json http://localhost:3000
```

Sign in, then close the recorder. Run:

```sh
PLAYWRIGHT_AUTH_STATE=tests/.auth/user.json pnpm test:e2e
```

The authenticated suite verifies completed onboarding redirects and saving, reopening, and saving a profile again. It restores the original bio afterward. It is explicitly skipped without a saved session; expired sessions fail and must be recaptured. Session files are ignored by Git and must remain private. Form validation, onboarding submission, and save-state behavior always run in Vitest without Clerk credentials.

For CI, install Chromium with `pnpm exec playwright install --with-deps chromium`, start the development stack, then run the same suites. Supply a fresh test session to include authenticated browser coverage. Reports, screenshots, and traces are ignored by Git.

## Backend

```sh
docker compose -f docker-compose.dev.yml exec -T backend python manage.py test api
```

Django discovers `server/api/tests/test_*.py`. Tests are grouped into status, authentication, profiles, avatars, and onboarding concurrency. Keep Django TestCase for database isolation and TransactionTestCase for real concurrent transactions; the concurrency suite requires PostgreSQL.

Backend endpoints belong in `server/api/views/`, grouped by purpose. App routes live in `server/api/urls.py`; `server/config/urls.py` mounts them. Models, serializers, authentication, migrations, and project settings retain their Django roles. Add separate Django apps when distinct domains emerge.
