# Tests

Run commands from the repository root unless noted.

## Frontend

From `client/`:

```sh
pnpm install --frozen-lockfile
pnpm test                 # Vitest: utilities and component interactions
pnpm test:watch           # Vitest watch mode
pnpm exec playwright install chromium firefox
pnpm test:e2e            # Playwright against the running local Docker stack
pnpm test:all            # Both suites
pnpm exec tsc --noEmit
pnpm lint
```

Start the configured local stack with `./scripts/dev-up.sh` before browser
tests, following [Development](DEVELOPMENT.md) . Tests default to
`http://localhost:3000` , keep the frontend's API_URL pointed at this stack.
Public-profile fixtures create unique temporary users through the local backend
container and delete them afterward. Run these against the development database
only.

- `client/tests/unit/` : TypeScript utilities and server helpers, mock
  network/framework boundaries.
- `client/tests/components/` : React Testing Library and user-event, keep real
  React hooks and verify user-visible behavior.
- `client/tests/e2e/` : Playwright, exercise Next.js server rendering and
  navigation in Chromium.
- `client/tests/fixtures/` : shared data. `tests/setup.ts` handles DOM
  assertions and cleanup.

The dialog animation regression runs Firefox to catch native animation resets
that Chromium and component tests do not reproduce.

Async Server Components are covered through Playwright rather than manually
invoking their internal component trees. Keep `.test.ts(x)` for Vitest and
`.spec.ts` for Playwright, the runners discover separate directories.

### Authenticated browser regression

Use a disposable, already-onboarded Clerk development account. Capture its
session locally:

```sh
cd client
mkdir -p tests/.auth
pnpm exec playwright codegen --save-storage=tests/.auth/user.json \
  http://localhost:3000
```

Sign in, then close the recorder. Run:

```sh
PLAYWRIGHT_AUTH_STATE=tests/.auth/user.json pnpm test:e2e
```

The authenticated suite verifies completed onboarding redirects, profile
editing, and draft create/save/reopen/edit/delete on desktop and mobile. It
restores the original bio and deletes temporary playgrounds afterward. It is
explicitly skipped without a saved session, expired sessions fail and must be
recaptured. Session files are ignored by Git and must remain private. Form
validation, onboarding submission, and editor save-state behavior always run in
Vitest without Clerk credentials. Editor tests replace the framework's dynamic
Monaco boundary with a text input, the authenticated browser tests verify the
real editor and worker.

For two-account draft privacy checks, capture a second onboarded disposable
account in `tests/.auth/other.json` , then run:

```sh
PLAYWRIGHT_AUTH_STATE=tests/.auth/user.json \
  PLAYWRIGHT_OTHER_AUTH_STATE=tests/.auth/other.json pnpm test:e2e
```

The draft component regressions cover editing during saves, lost first-save
responses, conflict locks (including failed reloads), session/account changes,
safe Markdown, navigation warnings, and late responses while React Activity
hides the editor. Native Back/Forward interception and crash recovery are
intentionally excluded.

For CI, install Chromium and Firefox with
`pnpm exec playwright install --with-deps chromium firefox` , start the
development stack, then run the same suites. Supply a fresh test session to
include authenticated browser coverage. Reports, screenshots, and traces are
ignored by Git.

## Backend

```sh
docker compose -f docker-compose.dev.yml exec -T backend python manage.py test \
  api
```

Django discovers `server/api/tests/test_*.py` . Tests are grouped into status,
authentication, profiles, avatars, playgrounds, and onboarding/playground
concurrency. Keep Django TestCase for database isolation and TransactionTestCase
for real concurrent transactions, the concurrency suites require PostgreSQL.

Run just the draft API and concurrency coverage with:

```sh
docker compose -f docker-compose.dev.yml exec -T backend python manage.py test \
  api.tests.test_playgrounds api.tests.test_playground_concurrency
```

Playground tests exercise HTTP contracts, content limits, owner/onboarding
enforcement, normalized tags, pagination, version conflicts, creation retries
after deletion, and the account limit. Concurrency tests use independent
PostgreSQL transactions to verify duplicate creation, quota races, competing
mutations, and shared tags. They use the isolated Django test database, not
existing development playgrounds.

Backend endpoints belong in `server/api/views/` , grouped by purpose. App routes
live in `server/api/urls.py` , `server/config/urls.py` mounts them. Models,
serializers, authentication, migrations, and project settings retain their
Django roles. Add separate Django apps when distinct domains emerge.

## Arguments and execution

Draft API and parser-contract tests load the same examples from
`tests/fixtures/arguments.json` , development Compose mounts that directory
read-only for both services. Editor tests cover literal argument chips, ordered
duplicates, removal, empty arguments, limits, and pending input on Save.
Argument quoting and limits are documented in `ARGUMENTS.md` .

The approved parser-contract seam also checks exact argument arrays and errors
against those examples in Python (`api.tests.test_arguments`) and TypeScript
(`tests/unit/arguments.test.ts`). Boundary cases verify UTF-8 bytes and empty
arguments counting toward the 64-argument limit. API/editor tests continue to
verify validation and saving through their existing interfaces.

The Go worker has privileged integration checks using real toolchains, nsjail,
PTYs, and WebSockets inside Linux. Ordinary `go test ./...` from `worker/` on
macOS skips Linux integration checks, so it does not verify sandbox isolation.
Public relay authorization tests run in `api.tests.test_terminal` , while job
admission, recovery, and anonymous reader access have backend regression
coverage.

Stop the worker and wait for active sessions to finish, then run from the copied
worker directory inside the VM:

```sh
sudo systemctl stop playground-worker
umask 022
sudo env CC=gcc-14 SANDBOX_INTEGRATION=1 go test -count=1 -v -timeout 60s ./...
sudo env CC=gcc-14 SANDBOX_WALL_TEST=1 go test -run \
  'Test(Session|Python)WallDeadline' -count=1 -v -timeout 260s
sudo env CC=gcc-14 SANDBOX_WALL_TEST=1 go test -run TestJavaScriptWallDeadline \
  -count=1 -v -timeout 135s
```

Run deadline tests separately from the integration suite, since cleanup
assertions require exclusive use of the VM. Privileged tests install the current
worker, launcher, and policies before running. Restart `playground-worker` after
checks pass. Provisioning and runtime maintenance are covered in
[Execution](EXECUTION.md) .

Execution browser tests require `EXECUTION_INTEGRATION=1` and a disposable
onboarded `PLAYWRIGHT_AUTH_STATE` . A passing run with those tests skipped does
not verify authenticated execution.

## Development scripts

These tests use stub commands and do not start or stop real services:

```sh
python3 -m unittest discover -s scripts/tests
bash -n scripts/dev-up.sh scripts/dev-down.sh scripts/publish-release.sh
```
