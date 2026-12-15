# Project overview

devplaygrounds lets authors publish programming examples with Markdown
documentation and editable code. Readers can change and run an example without
changing the author's saved content, and they can browse published playgrounds
without signing in. Creating and managing playgrounds requires a Clerk account.

## How the application fits together

The Next.js frontend displays playgrounds, provides the Monaco editor, and sends
application requests to Django. Django owns profiles, playgrounds, permissions,
and execution records in PostgreSQL. Clerk handles sign-in, while Django checks
identity and permissions before changing saved content.

The Go worker asks Django for work through the authenticated internal API, and
Django assigns it the oldest queued job. The worker runs the captured source and
arguments inside a Linux sandbox, then reports status and results. Terminal
input and output travel through a WebSocket relay, while a separate reconciler
handles expired jobs when the browser or worker disappears.

Development uses Docker Compose for the application and PostgreSQL, with a
separate Lima VM for the worker. The worker needs Linux namespaces, systemd, and
cgroup v2 because it compiles and runs untrusted programs with resource limits.
Supported playground languages are C++23, Python, and JavaScript on Node.js.

## Where to make changes

| Directory | Responsibility |
| --- | --- |
| `client/` | Next.js routes, shared UI, editor, terminal, and browser tests |
| `server/api/` | Django API, models, permissions, migrations, and tests |
| `worker/` | Execution service, sandbox, launcher, and provisioning |
| `scripts/` | Development startup/shutdown and release publishing |
| `tests/fixtures/` | Argument examples shared by frontend and backend tests |

Backend endpoints are grouped by purpose in `server/api/views/` , with routes in
`server/api/urls.py` . Project settings and ASGI configuration live in
`server/config/` . Keep authorization and saved-content rules on the backend,
since readers can call the API directly.

## Documentation

- [Development](DEVELOPMENT.md) covers the existing local setup and daily
  commands.
- [Execution](EXECUTION.md) covers worker provisioning, transport, sandbox
  limits, and runtime maintenance.
- [Testing](TESTING.md) covers checks and the services or credentials they
  require.
- [Arguments](ARGUMENTS.md) describes literal argument entry and parsing.
- [Glossary](GLOSSARY.md) defines the terms used in the application.

`docs/` contains maintained reference material. `localdocs/` is a separate local
repository containing planning, investigations, course writing, and historical
verification records. Those notes can describe earlier behavior, so use the
source and maintained docs when changing the application.
