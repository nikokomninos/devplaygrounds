# Local development

The existing setup uses Docker Compose for PostgreSQL, Django, Next.js, and the
execution reconciler, with a separate Lima VM for the execution worker. The
supplied Lima configuration targets Apple Silicon. Worker provisioning supports
Ubuntu 24.04 on ARM64 and AMD64, but the repository does not provide an
equivalent automated Windows or Linux host setup.

## Configuration

Install Docker with Compose and Lima before starting. You also need a Clerk
development application for sign-in, with the same application configured in the
frontend and backend. For tests outside Docker, the frontend image uses Node.js
24 and pnpm 11.9.0, while the worker requires Go 1.23.0 or newer.

Copy the example files from the repository root:

```sh
cp .env.example .env
cp client/.env.example client/.env.local
```

Set the root `DJANGO_SECRET_KEY` and `CLERK_SECRET_KEY` , then set
`NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY` in
`client/.env.local` . Keep `API_URL=http://backend:8080` for the Docker frontend
and `PUBLIC_ORIGIN=http://localhost:3000` for local use. The PostgreSQL values
in the root example are development defaults.

Execution also needs a shared worker key, which the example file does not
supply. Set `EXECUTION_WORKER_KEY_FILE` in the root `.env` to its absolute host
path, then install the same key in the VM as described in
[Execution](EXECUTION.md) . Add `host.lima.internal` to `DJANGO_ALLOWED_HOSTS`
so the worker can reach Django. Keep keys and local environment files out of
source control.

Provision the worker VM and install its service before using the startup script.
That initial setup is separate from daily startup.

## Start and stop

From the repository root:

```sh
./scripts/dev-up.sh
./scripts/dev-down.sh
```

Startup waits for the database and backend, applies migrations, starts the
frontend and reconciler, then starts the execution VM and worker. Open
`http://localhost:3000` once the frontend is ready. Shutdown stops the VM and
Compose services while preserving database volumes and the VM disk. Both scripts
also work when called by their full path from another directory.

The scripts find `limactl` on PATH, with a fallback at
`$HOME/.local/opt/devplaygrounds-lima/bin/limactl` . They require an existing
`devplaygrounds-execution` VM and do not provision it or create secrets.

## Check the application

Browse public playgrounds, then sign in and complete onboarding. Create a
playground, save it, and run a small program. Check that terminal input and
output work, then stop the program. A page loading successfully does not
establish that the worker is configured correctly.

Use [Testing](TESTING.md) for automated checks. Rebuild the backend image after
changing its dependencies or server configuration, and copy updated worker
sources into the VM before rebuilding or testing the worker. Editing the host
checkout alone does not update the VM.
