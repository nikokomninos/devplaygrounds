# Interactive Linux execution

Ticket 02 adds `playground-compile --session` alongside the compile-only command. Provision the dedicated Linux VM with `provision.sh` before using it. The VM is local tooling; no browser or public listener is enabled by this ticket.

The first JSON line on stdin contains `source` and an `arguments` array. Later lines contain `type: input` with base64 `data`, `type: resize` with `rows`/`cols`, or `type: stop`. EOF cancels execution. Input chunks are limited to 4 KiB and queues are bounded; input flooding terminates the session rather than blocking supervision.

Output JSON lines contain `diagnostics` or `output` events with base64 bytes, a `running` event with `runtime_seconds: 120`, and a terminal `result` with an outcome. Preserve the bytes rather than interpreting them as HTML. Compiler and runtime output share a 64 KiB limit. Input echo is ordinary terminal output; no independent stdin transcript is recorded.

Each session is a transient systemd service with its own 64 MiB tmpfs workspace. Compilation uses the existing GCC/nsjail profile. Runtime lowers the aggregate memory bound to 256 MiB and the service task limit to 16; the runtime namespace has an additional bounded scratch tmpfs. Separate child cgroups count sandbox CPU without charging the Go coordinator. Compiler CPU is limited to 10 seconds, runtime CPU to 2 seconds, and runtime wall time to 120 seconds. Sampling is every 20 ms, with bounded output writes of at most 100 ms; scheduling may cause small enforcement overshoot.

The trusted C terminal launcher makes the program a child of namespace PID 1 and places its process group in the terminal foreground. This preserves both default Ctrl+C termination and custom interrupt handlers without interrupting nsjail's supervisor. It launches the compiled executable directly, never a shell. A fresh PTY restores terminal settings between sessions.

Stop and failures kill the sandbox namespace; systemd kills all remaining service descendants. `ExecStopPost` unmounts and removes source/binary workspace even if the Go coordinator is killed. The outer command forwards the final outcome only after cleanup has completed. The service has an independent 145-second lifetime bound if supervision disappears. Slow output consumers receive a bounded write timeout and trigger termination; they cannot freeze CPU/Stop checks.

Run from the copied worker directory inside Linux as root:

```sh
sudo systemctl stop playground-worker
CC=gcc-14 SANDBOX_INTEGRATION=1 go test -count=1 -v -timeout 60s ./...
CC=gcc-14 SANDBOX_WALL_TEST=1 go test -run TestSessionWallDeadline -count=1 -v -timeout 135s
```

Privileged tests rebuild the installed worker and terminal launcher from the current sources first. Run the full-wall test separately: session cleanup assertions assume the integration suite owns the active test sessions. Tests cover interactive prompt/arguments, interrupt handlers and default interrupts, EOF, raw input, resize, cursor bytes, CPU with open/closed terminal descriptors, output flooding, network denial, process/memory/scratch bounds, Stop, coordinator SIGKILL, and an unread output pipe. Ordinary macOS tests skip Linux integration explicitly.

`CC=gcc-14` selects the installed compiler for Go's race-enabled worker build on a clean Ubuntu Server installation.

Stop the application worker and wait for any live sessions to finish before these tests; they assert the VM has no leftover sessions. The final isolated suite passed with `go test -race` in 21.625 seconds. A prior run sharing the VM reported overlapping workspaces, so shared-host cleanup assertions are not a valid verification setup.

The two-minute wall test passed at 120.12 seconds. The Linux suite also passes the durable claim/control/report bridge and a regression with 1,150 tiny output writes. AWS and full reconnect controls remain later tickets.

## Draft execution service

For the already provisioned local setup, run `./scripts/dev-up.sh` from the repository root to start Compose, apply migrations, start the Lima VM, and start its worker. Run `./scripts/dev-down.sh` to stop both Compose and the VM while preserving database volumes and the VM disk. Both scripts also work when invoked from another directory. They find Lima on PATH or at the existing local installation path. Initial VM provisioning and secret setup remain separate steps below.

`playground-compile --serve` listens only on VM loopback port 8801. `jobs.go` claims one Django job at a time through `/internal/worker/jobs/claim`, then exchanges lease-checked controls and reports. It has no database credentials. The loopback session handler reuses the proven supervisor rather than launching user programs itself. Failed API calls stop local work; programs are never retried automatically.

Create `/etc/devplaygrounds/worker.env` in the VM with:

```sh
EXECUTION_WORKER_KEY_FILE=/etc/devplaygrounds/worker.key
EXECUTION_API_URL=http://host.lima.internal:8080
```

Install the separately supplied worker key as a root-owned mode-600 file at that path. Django reads the same key from its `EXECUTION_WORKER_KEY_FILE`; the development Compose mount takes the host key-file path from the root `.env`. Never put the key in frontend environment variables or source control. Add `host.lima.internal` to development `DJANGO_ALLOWED_HOSTS` so VM requests can reach Django.

```sh
sudo install -m644 playground-worker.service /etc/systemd/system/playground-worker.service
sudo systemctl daemon-reload
sudo systemctl start playground-worker
```

The service unit requires the environment/key files first. It is intentionally not enabled automatically by provisioning. Stop it with `sudo systemctl stop playground-worker`; stop the VM with `limactl stop devplaygrounds-execution`.

For the combined Proxmox deployment, set `EXECUTION_API_URL=http://127.0.0.1:8080` and `EXECUTION_WORKER_KEY_FILE=/etc/devplaygrounds/execution-worker-key` in `/etc/devplaygrounds/worker.env`. Protect the environment file with root ownership and mode 600. The shared worker key must be root-owned with group 10001 and mode 640 so the non-root Django container can read the Compose secret. Use the same host key path in `.env.production`. Install the service unit as above, then use `sudo systemctl enable --now playground-worker` after sandbox tests succeed. Run application migrations before starting Django and the reconciler. The worker waits for Django to become available before it can claim jobs.

Proxmox AMD64 verification on November 30, 2026 passed the complete sandbox integration suite in 24.554 seconds and the separate wall-deadline test in 120.15 seconds. The successful-compilation test first reproduced a missing AMD64 dynamic-loader path. Both sandbox profiles now include read-only `/lib64` when present. The clean Ubuntu Server test run also required selecting `gcc-14` for the race-enabled worker build.

The browser uses xterm.js 6 and the fit addon. Interactive input, resize, and output use one WebSocket: browser → Next's `/ws/executions/:id` rewrite → Django ASGI → the private Go worker. Django issues a ten-second signed connection ticket through the authenticated, account/editor-bound API. The ticket is sent in the first frame, never in a URL; the worker credential remains server-side. Django checks the configured Clerk origins, current job ownership, editor identity, cancellation, and lease before connecting. Go permits one attachment per execution and rejects takeover. There is no automatic reconnect or program retry.

Django runs under Uvicorn, using `config.asgi:application`. Rebuild the backend image after dependency/server changes. `EXECUTION_WORKER_URL` defaults to `http://host.docker.internal:8801` in Compose; configure an HTTPS private upstream for a remote deployment. Worker builds now require Go 1.23.0 or newer (the existing Ubuntu Go toolchain downloads the required version automatically on first build).

Four-second SSE streams remain for durable status, queued/compile feedback, and periodic Clerk/account checks. They use an async iterator under ASGI so responses stream rather than buffering until completion. They never echo a keystroke after the WebSocket attaches. Input/output travels directly through the live relay without per-keystroke HTTP requests or database polling. Stream/socket failures stop input and request termination; a closed WebSocket terminates its sandbox promptly, with server disconnect/lease bounds as fallback. Full reconnect/restart controls remain tickets 08–09.

Source and parsed arguments are immutable job snapshots, including unsaved drafts and pending argument entry. Results are requester/editor private. Live input is not persisted; only terminal echo can remain in retained output. The legacy HTTP control queue remains sequence-acknowledged for compatibility, but the terminal no longer uses it for typing. Compiler diagnostics render as text outside the terminal. Clipboard/title OSC sequences and link activation are blocked.

Only unpublished adjacent output bytes are coalesced. Published event indices remain stable for replay. Combined compiler/runtime bytes stay capped at 64 KiB. Transport retains at most 4,096 events including a reserved final outcome; exceeding this control/event budget stops execution with output-limit feedback after cleanup. Input chunks are at most 4 KiB, total delivered input 64 KiB, with bounded browser/API/worker queues. Slow consumers cannot block the sandbox supervisor. The live worker queue holds at most 32 frames; the relay and browser bound queued frames and write time. Aggregate input is enforced in the sandbox supervisor across all transports.

## Admission and recovery

PostgreSQL serializes admission and claims. Limits are eight outstanding jobs globally, one per account, three per connection peer, ten accepted jobs per account per minute, and thirty per peer per minute. Account/peer rejection returns 429; global capacity returns 503. Forwarded IP headers are ignored: local users behind the Next BFF share its conservative peer bucket. Configure a verified proxy boundary before using client IPs in deployment.

Queued jobs expire after 30 seconds; disconnected sessions request termination after ten seconds without status traffic. The runtime countdown begins on the first program-running event and never restarts. Stop remains pending until the worker confirms cleanup. A 180-second fixed claim lease exceeds the independent 145-second systemd service bound, so an interrupted worker cannot overlap its replacement. Expired reports cannot revive recovered jobs.

The Compose `execution-reconciler` service runs `python manage.py reconcile_executions --watch` every second, independently of browsers and the Go worker. Claims/status requests also reconcile deadlines. Run migrations before starting this service. A production deployment must keep `/internal/worker/` off public ingress, use a private authenticated connection, and run the reconciler alongside Django; public ingress and AWS deployment are ticket 12.

## Verification

`server/api/tests/test_executions.py` exercises authorization, immutable claims, single-slot/account admission races, cancel-versus-claim, repeated Stop, stale reports, deadlines, input acknowledgement, capacity and forwarded-IP spoofing against PostgreSQL. Browser workflow tests are in `client/tests/e2e/executions.spec.ts`; enable them with `EXECUTION_INTEGRATION=1` and a disposable onboarded `PLAYWRIGHT_AUTH_STATE`. A plain passing/skipped Playwright run does not establish authenticated execution.


## Live transport verification

`worker/socket_test.go` exercises real PTY WebSocket I/O, takeover rejection, and disconnect termination. `worker/input_limit_test.go` verifies the aggregate 64 KiB input budget. `server/api/tests/test_terminal.py` tests the public ASGI relay, origin rejection, invalid/expired/wrong-job tickets, identity forwarding, ordered bytes, and upstream closure. Existing job admission/lease tests still apply. Linux integration with the race detector passed in 24.254 seconds after this change; the separate two-minute wall gate was not repeated because its enforcement is unchanged.

A local browser measurement used a raw-mode C++ reader/writer and timed input events until xterm's DOM output changed. Five original samples were 506.0, 334.1, 260.3, 207.6, and 270.3 ms; five live-transport samples were 18.5, 5.6, 14.4, 3.9, and 12.6 ms. These are small development measurements, not a production latency guarantee; original input included a short burst, while the new samples were spaced. No input text or credentials were included in the timing output.

## Python runtime

Python sessions execute one `main.py` directly using CPython 3.14.10. The interpreter is installed at `/opt/devplaygrounds/python/3.14.10`, separately from Ubuntu's system Python. `worker/provision-python.sh` downloads the official source archive, verifies its pinned SHA-256 checksum, builds without pip, and checks required native-module imports. `worker/provision.sh` invokes it during fresh provisioning. The source and checksum come from https://www.python.org/downloads/release/python-31410/.

The trusted terminal launcher accepts a worker-selected executable and argument array. Python uses `-I -S -B -u -X utf8`: isolated imports, no site initialization or bytecode caches, unbuffered UTF-8 I/O. User arguments follow `/session/main.py` literally. Syntax errors and tracebacks use the terminal; nonzero exits produce runtime errors. Missing or mismatched interpreters are infrastructure failures. Python uses the existing runtime CPU, memory, wall, process, output, input, and scratch limits; there is no separate compilation phase. Standard-library features remain subject to namespace and network restrictions.

### Updating an existing execution VM

Transfer only the worker directory to the Ubuntu 24.04 ARM64/AMD64 VM. In that checkout, build the Python runtime before the maintenance window:

```sh
sudo bash provision-python.sh
```

When no execution sessions are active, stop the application worker and install/test the updated execution components:

```sh
sudo systemctl stop playground-worker
sudo env CC=gcc-14 SANDBOX_INTEGRATION=1 go test -count=1 -v -timeout 60s ./...
sudo env CC=gcc-14 SANDBOX_WALL_TEST=1 go test -run 'Test(Session|Python)WallDeadline' -count=1 -v -timeout 260s
```

The integration setup installs the current worker binary, terminal launcher, and runtime sandbox policy. Apply Django migration `0009` before deploying the matching application code or restarting the worker. Deploy the client/backend together with the catalog change; do not advertise Python against an old worker. Restart `playground-worker` only after tests pass. Verify a Python and a C++ browser execution after deployment.

A patch update must change the exact pin in provisioning, worker version checking/launch arguments, the read-only sandbox mount, and backend toolchain metadata together, then repeat both architecture checks. Existing saved Python playgrounds follow the installed patch. Do not mark ticket 23 complete until production AMD64 verification is recorded.

### Production Python verification

December 5, 2026: Ubuntu 24.04.5 AMD64 passed the complete real sandbox suite in 30.894 seconds, with C++ and Python wall-deadline checks passing at 120.16 and 120.09 seconds. Public-site interactive executions passed for both languages; disposable verification records were removed. CPython 3.14.10 is installed separately from system Python and the normal production worker is active.

Run privileged integration builds with `umask 022`. The sandbox UID must be able to execute the trusted terminal launcher (mode 755). An initial maintenance shell using `umask 077` produced a root-only launcher and caused both runtime paths to fail; the rollback restored prior components, and rerunning with normal permissions passed. This was a test-installation permission issue, not a sandbox-policy change.

## JavaScript (Node.js) runtime

JavaScript sessions execute one `main.mjs` ES module with Node.js 26.14.0, including built-in imports and top-level `await`. `worker/provision-node.sh` installs checksum-verified official Linux ARM64/x64 binaries at `/opt/devplaygrounds/node/26.14.0`, separately from system tools. Only the runtime binary and license are installed; npm and third-party packages are not supplied. The exact release and checksum manifest are published at https://nodejs.org/en/blog/release/v26.14.0/ and https://nodejs.org/dist/v26.14.0/SHASUMS256.txt.

The worker validates the pinned version and launches Node directly with `--no-global-search-paths`. Provisioning and version checks ignore host `NODE_OPTIONS`/`NODE_PATH`; the sandbox already drops host environment variables. Arguments are literal entries in `process.argv.slice(2)`. Use Node built-ins such as `node:readline/promises` for interactive UTF-8 terminal input. There is no browser DOM, browser `prompt()`, transpilation, or separate syntax-check phase. Syntax errors and exceptions use terminal output and nonzero exit results.

JavaScript has a separately approved 4096 MiB per-process virtual-address limit and 32 tasks for the whole session service. These accommodate V8 code reservations, libuv pools, and worker threads. Aggregate physical memory remains 256 MiB, CPU 2 seconds, wall time 120 seconds, and existing input/output/scratch budgets remain unchanged. C++ and Python retain their 1024 MiB virtual-address and 16-task runtime limits. Virtual reservation is not additional physical-memory allowance. Worker threads and subprocesses remain subject to these limits and normal sandbox isolation/cleanup.

The initial ARM64 session used 15 tasks before asynchronous work. Under the original caps, async filesystem/crypto exhausted service tasks, and one worker failed to reserve V8 code space. Trusted host probes measured roughly 2 GiB virtual versus 56 MiB resident memory with one worker. The user approved the Node-specific cap changes before they were applied; all untrusted runtime execution remains governed by cgroups and nsjail.

For an existing execution VM, run `sudo bash provision-node.sh` from the updated worker checkout before the worker tests. Apply migration `0010` and coordinate the catalog/application release with the updated worker and runtime mount. Stop the worker before exclusive tests, use `umask 022`, and run:

```sh
sudo env CC=gcc-14 SANDBOX_INTEGRATION=1 go test -count=1 -v -timeout 60s ./...
sudo env CC=gcc-14 SANDBOX_WALL_TEST=1 go test -run TestJavaScriptWallDeadline -count=1 -v -timeout 135s
```

Patch updates must change the provisioning pin/checksums, worker version check/launch path, read-only runtime mount, and backend toolchain metadata together. Repeat ARM64 and AMD64 checks before enabling the updated runtime. Production AMD64 verification is recorded below.

### Production Node.js verification

Frontend/backend revision `06f574f7750ad3fb5bffbfdb0ab410ecd9490482` and migration `0010` were verified before provisioning the host runtime. Ubuntu AMD64 passed the complete real sandbox suite in 36.474 seconds, including existing C++/Python behavior and JavaScript isolation/resource/lifecycle checks. The JavaScript wall-deadline check passed at 120.10 seconds. Node.js 26.14.0 is installed separately from system tools; the normal worker build is active.

Public-site interactive executions passed for JavaScript, Python, and C++ in both Firefox and Chromium, including JavaScript autocomplete and zero uncaught browser errors. Durable outcomes were `COMPLETED/SUCCESS` for all six runs. Temporary verification records were removed, and no session workspaces or running session units remained afterward. Prior worker components are retained in `/var/backups/devplaygrounds-06f574f-before-node-tests`; root-owned provisioning, integration, and deadline logs use `/var/log/devplaygrounds-node-06f574f-*`.
