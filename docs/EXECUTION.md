# Execution

The Go worker runs captured source and arguments in a dedicated Linux
environment, while Django stores job state and checks access. Use
[Development](DEVELOPMENT.md) for application configuration and
[Testing](TESTING.md) for the checks to run after changes.

## Provision the worker

`worker/provision.sh` supports Ubuntu 24.04 ARM64 and AMD64 with systemd and
cgroup v2. The supplied Lima image targets Apple Silicon, with 2 CPUs, 3 GiB
RAM, a 12 GiB disk, and no host-directory mounts.

From the repository root:

```sh
limactl start --yes --name=devplaygrounds-execution worker/linux.yaml
limactl shell --workdir=/tmp devplaygrounds-execution mkdir -p \
  /tmp/playground-worker
limactl copy --recursive worker/. \
  devplaygrounds-execution:/tmp/playground-worker/
limactl shell --workdir=/tmp/playground-worker devplaygrounds-execution sudo \
  bash provision.sh
```

Provisioning installs GCC 14.2.0 (`14.2.0-4ubuntu2~24.04.1`), the pinned Python
and Node.js runtimes, and nsjail at `d1d9af34c61daf834b843d58100a108c7cc2c574` ,
including its kafel submodule. It builds the worker and terminal launcher,
installs sandbox policies, and runs integration tests. If pinned packages or
images leave their upstream mirrors, update the pins deliberately and repeat
verification.

Transfer only worker sources and configuration into the VM, since the sandbox
must not have access to the project root, host home directories, or application
secrets. Provisioning requires Linux root to create namespaces, mounts, and
systemd services, while submitted programs run as UID/GID 65534 with
capabilities dropped.

## Worker service and live transport

`playground-compile --serve` listens only on VM loopback port 8801. `jobs.go`
claims one Django job at a time through `/internal/worker/jobs/claim` , then
exchanges lease-checked controls and reports. It has no database credentials.
The loopback session handler reuses the proven supervisor rather than launching
user programs itself. Failed API calls stop local work, and programs are never
retried automatically.

Create `/etc/devplaygrounds/worker.env` in the VM with:

```sh
EXECUTION_WORKER_KEY_FILE=/etc/devplaygrounds/worker.key
EXECUTION_API_URL=http://host.lima.internal:8080
```

Install the separately supplied worker key as a root-owned mode-600 file at that
path. Django reads the same key from its `EXECUTION_WORKER_KEY_FILE` , while the
development Compose mount takes the host key-file path from the root `.env` .
Never put the key in frontend environment variables or source control. Add
`host.lima.internal` to development `DJANGO_ALLOWED_HOSTS` so VM requests can
reach Django.

```sh
sudo install -m644 playground-worker.service \
  /etc/systemd/system/playground-worker.service
sudo systemctl daemon-reload
sudo systemctl start playground-worker
```

The service unit requires the environment/key files first. It is intentionally
not enabled automatically by provisioning. Stop it with
`sudo systemctl stop playground-worker` , and stop the VM with
`limactl stop devplaygrounds-execution` .

For the combined Proxmox deployment, set
`EXECUTION_API_URL=http://127.0.0.1:8080` and
`EXECUTION_WORKER_KEY_FILE=/etc/devplaygrounds/execution-worker-key` in
`/etc/devplaygrounds/worker.env` . Protect the environment file with root
ownership and mode 600. The shared worker key must be root-owned with group
10001 and mode 640 so the non-root Django container can read the Compose secret.
Use the same host key path in `.env.production` . Install the service unit as
above, then use `sudo systemctl enable --now playground-worker` after sandbox
tests succeed. Run application migrations before starting Django and the
reconciler. The worker waits for Django to become available before it can claim
jobs.

The browser uses xterm.js 6 and the fit addon. Interactive input, resize, and
output use one WebSocket: browser → Next's `/ws/executions/:id` rewrite → Django
ASGI → the private Go worker. Django issues a ten-second signed connection
ticket through the requester/editor-bound API. The ticket is sent in the first
frame, never in a URL, and the worker credential remains server-side. Django
checks the configured Clerk origins, current requester ownership, editor
identity, cancellation, and lease before connecting. Go permits one attachment
per execution and rejects takeover. There is no automatic reconnect or program
retry.

Django runs under Uvicorn, using `config.asgi:application` . Rebuild the backend
image after dependency/server changes. `EXECUTION_WORKER_URL` defaults to
`http://host.docker.internal:8801` in Compose. Configure an HTTPS private
upstream for a remote deployment. Worker builds require Go 1.23.0 or newer (the
existing Ubuntu Go toolchain downloads the required version automatically on
first build).

Four-second SSE streams remain for durable status, queued/compile feedback, and
periodic Clerk/account checks. They use an async iterator under ASGI so
responses stream rather than buffering until completion. They never echo a
keystroke after the WebSocket attaches. Input/output travels directly through
the live relay without per-keystroke HTTP requests or database polling.
Stream/socket failures stop input and request termination. A closed WebSocket
terminates its sandbox promptly, with server disconnect/lease bounds as
fallback.

Source and parsed arguments are immutable job snapshots, including unsaved
drafts and pending argument entry. Results are private to the requester and
editor, including anonymous reader sessions. Live input is not stored, though
terminal echo can remain in retained output. The legacy HTTP control queue
remains sequence-acknowledged for compatibility, but the terminal no longer uses
it for typing. Compiler diagnostics render as text outside the terminal.
Clipboard/title OSC sequences and link activation are blocked.

Only unpublished adjacent output bytes are coalesced. Published event indices
remain stable for replay. Combined compiler/runtime bytes stay capped at 64 KiB.
Transport retains at most 4,096 events including a reserved final outcome.
Exceeding this control/event budget stops execution with output-limit feedback
after cleanup. Input chunks are at most 4 KiB, total delivered input 64 KiB,
with bounded browser/API/worker queues. Slow consumers cannot block the sandbox
supervisor. The live worker queue holds at most 32 frames, while the relay and
browser bound queued frames and write time. Aggregate input is enforced in the
sandbox supervisor across all transports.

## Admission and recovery

PostgreSQL serializes admission and claims. Limits are eight outstanding jobs
globally, one per requester, three per connection peer, ten accepted jobs per
requester per minute, and thirty per peer per minute. Requester/peer rejection
returns 429, while global capacity returns 503. Forwarded IP headers are
ignored: local users behind the Next BFF share its conservative peer bucket.
Configure a verified proxy boundary before using client IPs in deployment.

Queued jobs expire after 30 seconds, and disconnected sessions request
termination after ten seconds without status traffic. The runtime countdown
begins on the first program-running event and never restarts. Stop remains
pending until the worker confirms cleanup. A 180-second fixed claim lease
exceeds the independent 145-second systemd service bound, so an interrupted
worker cannot overlap its replacement. Expired reports cannot revive recovered
jobs.

The Compose `execution-reconciler` service runs
`python manage.py reconcile_executions --watch` every second, independently of
browsers and the Go worker. Claims/status requests also reconcile deadlines. Run
migrations before starting this service. A production deployment must keep
`/internal/worker/` off public ingress, use a private authenticated connection,
and run the reconciler alongside Django.

## Sandbox and session protocol

The first JSON line on stdin contains `source` , an `arguments` array, and an
optional `language` (`cpp`, `python` , or `javascript` , defaulting to C++).
Later lines contain `type: input` with base64 `data` , `type: resize` with
`rows` /`cols`, or `type: stop` . EOF cancels execution. Input chunks are
limited to 4 KiB and queues are bounded, so input flooding terminates the
session rather than blocking supervision.

Output JSON lines contain `diagnostics` or `output` events with base64 bytes, a
`running` event with `runtime_seconds: 120` , and a terminal `result` with an
outcome. Preserve the bytes rather than interpreting them as HTML. Compiler and
runtime output share a 64 KiB limit. Input echo is ordinary terminal output, and
no independent stdin transcript is recorded.

Each session is a transient systemd service with its own 64 MiB tmpfs workspace.
Compilation uses the existing GCC/nsjail profile. Runtime lowers the aggregate
memory bound to 256 MiB and the service task limit to 16 for C++ and Python,
while the runtime namespace has an additional bounded scratch tmpfs. Separate
child cgroups count sandbox CPU without charging the Go coordinator. Compiler
CPU is limited to 10 seconds, runtime CPU to 2 seconds, and runtime wall time to
120 seconds. Sampling is every 20 ms, with bounded output writes of at most 100
ms. Scheduling may cause small enforcement overshoot.

The trusted C terminal launcher makes the program a child of namespace PID 1 and
places its process group in the terminal foreground. This preserves both default
Ctrl+C termination and custom interrupt handlers without interrupting nsjail's
supervisor. It launches the compiled executable directly, never a shell. A fresh
PTY restores terminal settings between sessions.

Stop and failures kill the sandbox namespace, and systemd kills all remaining
service descendants. `ExecStopPost` unmounts and removes source/binary workspace
even if the Go coordinator is killed. The outer command forwards the final
outcome only after cleanup has completed. The service has an independent
145-second lifetime bound if supervision disappears. Slow output consumers
receive a bounded write timeout and trigger termination, so they cannot freeze
CPU/Stop checks.

## Compile-only command

`playground-compile` also accepts C++ source through stdin and returns JSON
diagnostics without running the binary. Its compile profile limits source and
captured output to 65,536 bytes each, aggregate CPU to 10 seconds, memory to 512
MiB with no swap, and the service to 32 tasks. The disposable workspace is a 64
MiB tmpfs with 1,024 inodes and a 32 MiB per-file limit. A 20-second systemd
deadline and 25-second client watchdog bound the command.

`SUCCESS` from this command means compilation succeeded. Diagnostics contain raw
compiler data and must be rendered as text. CPU and memory measurements are
samples, so they should not be treated as exact accounting or production
benchmarks.

## Python runtime

Python sessions execute one `main.py` directly using CPython 3.14.10. The
interpreter is installed at `/opt/devplaygrounds/python/3.14.10` , separately
from Ubuntu's system Python. `worker/provision-python.sh` downloads the official
source archive, verifies its pinned SHA-256 checksum, builds without pip, and
checks required native-module imports. `worker/provision.sh` invokes it during
fresh provisioning. The source and checksum come from
https://www.python.org/downloads/release/python-31410/.

The trusted terminal launcher accepts a worker-selected executable and argument
array. Python uses `-I -S -B -u -X utf8` : isolated imports, no site
initialization or bytecode caches, unbuffered UTF-8 I/O. User arguments follow
`/session/main.py` literally. Syntax errors and tracebacks use the terminal, and
nonzero exits produce runtime errors. Missing or mismatched interpreters are
infrastructure failures. Python uses the existing runtime CPU, memory, wall,
process, output, input, and scratch limits. There is no separate compilation
phase. Standard-library features remain subject to namespace and network
restrictions.

### Updating an existing execution VM

Transfer only the worker directory to the Ubuntu 24.04 ARM64/AMD64 VM. In that
checkout, build the Python runtime before the maintenance window:

```sh
sudo bash provision-python.sh
```

When no execution sessions are active, stop the application worker and
install/test the updated execution components:

```sh
sudo systemctl stop playground-worker
sudo env CC=gcc-14 SANDBOX_INTEGRATION=1 go test -count=1 -v -timeout 60s ./...
sudo env CC=gcc-14 SANDBOX_WALL_TEST=1 go test -run \
  'Test(Session|Python)WallDeadline' -count=1 -v -timeout 260s
```

The integration setup installs the current worker binary, terminal launcher, and
runtime sandbox policy. Apply Django migration `0009` before deploying the
matching application code or restarting the worker. Deploy the client/backend
together with the catalog change. Do not advertise Python against an old worker.
Restart `playground-worker` only after tests pass. Verify a Python and a C++
browser execution after deployment.

A patch update must change the exact pin in provisioning, worker version
checking/launch arguments, the read-only sandbox mount, and backend toolchain
metadata together, then repeat both architecture checks. Existing saved Python
playgrounds follow the installed patch.

## JavaScript (Node.js) runtime

JavaScript sessions execute one `main.mjs` ES module with Node.js 26.14.0,
including built-in imports and top-level `await` . `worker/provision-node.sh`
installs checksum-verified official Linux ARM64/x64 binaries at
`/opt/devplaygrounds/node/26.14.0` , separately from system tools. Only the
runtime binary and license are installed, while npm and third-party packages are
not supplied. The exact release and checksum manifest are published at
https://nodejs.org/en/blog/release/v26.14.0/ and
https://nodejs.org/dist/v26.14.0/SHASUMS256.txt.

The worker validates the pinned version and launches Node directly with
`--no-global-search-paths` . Provisioning and version checks ignore host
`NODE_OPTIONS` /`NODE_PATH`, and the sandbox already drops host environment
variables. Arguments are literal entries in `process.argv.slice(2)` . Use Node
built-ins such as `node:readline/promises` for interactive UTF-8 terminal input.
There is no browser DOM, browser `prompt()` , transpilation, or separate
syntax-check phase. Syntax errors and exceptions use terminal output and nonzero
exit results.

JavaScript has a 4096 MiB per-process virtual-address limit and 32 tasks for the
whole session service. These accommodate V8 code reservations, libuv pools, and
worker threads. Aggregate physical memory remains 256 MiB, CPU 2 seconds, wall
time 120 seconds, and existing input/output/scratch budgets remain unchanged.
C++ and Python retain their 1024 MiB virtual-address and 16-task runtime limits.
Virtual reservation is not additional physical-memory allowance. Worker threads
and subprocesses remain subject to these limits and normal sandbox
isolation/cleanup.

For an existing execution VM, run `sudo bash provision-node.sh` from the updated
worker checkout before the worker tests. Apply migration `0010` and coordinate
the catalog/application release with the updated worker and runtime mount. Stop
the worker before exclusive tests, use `umask 022` , and run:

```sh
sudo env CC=gcc-14 SANDBOX_INTEGRATION=1 go test -count=1 -v -timeout 60s ./...
sudo env CC=gcc-14 SANDBOX_WALL_TEST=1 go test -run TestJavaScriptWallDeadline \
  -count=1 -v -timeout 135s
```

Patch updates must change the provisioning pin/checksums, worker version
check/launch path, read-only runtime mount, and backend toolchain metadata
together. Repeat ARM64 and AMD64 checks before enabling the updated runtime.

## Updating and verifying the worker

Run privileged builds with `umask 022` , since the sandbox UID must be able to
execute the trusted terminal launcher at mode 755. Stop the application worker
and wait for active sessions to finish before integration tests, because cleanup
checks assume exclusive use of the VM.

Update runtime pins, launch paths, version checks, sandbox mounts, and backend
toolchain metadata together. Apply application migrations before restarting
services, and check browser executions after deployment. Verify ARM64 and AMD64
before enabling a runtime change on both architectures.

Historical measurements and deployment records are preserved in the separate
localdocs repository under `history/execution-2026-12-14/` . They describe
earlier verification runs and do not establish that the current checkout has
been tested.
