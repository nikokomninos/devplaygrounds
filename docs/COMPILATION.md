# Linux compilation spike

Ticket 01 compiles one C++23 source file and emits JSON; it does not execute the resulting binary or connect to Django. Read `main.go` in this order: bounded source input, version check, temporary source, transient systemd service, bounded diagnostics, and result/cleanup. `compile.cfg` supplies namespace, filesystem, UID, and seccomp isolation; systemd supplies aggregate resource limits and kills the whole service group.

## Local VM

`worker/provision.sh` supports Ubuntu 24.04 ARM64 and AMD64 VMs with systemd and cgroup v2. The Proxmox demo uses Ubuntu Server AMD64. Provisioning installs the same pinned compiler and nsjail on both architectures, then runs the sandbox integration suite. Run the separate wall-deadline test from [SESSIONS.md](SESSIONS.md) afterward. AMD64 sandbox behavior must be verified on the target VM before public execution.

The measured setup uses Lima 2.3.0 on Apple Silicon, Ubuntu 24.04 ARM64, and GCC 14.2.0 (`14.2.0-4ubuntu2~24.04.1`). nsjail is pinned to `d1d9af34c61daf834b843d58100a108c7cc2c574`, including its pinned kafel submodule. Install Lima from its official release or Homebrew, then run from the repository root:

```sh
limactl start --yes --name=devplaygrounds-execution worker/linux.yaml
limactl shell --workdir=/tmp devplaygrounds-execution mkdir -p /tmp/playground-worker
limactl copy --recursive worker/. devplaygrounds-execution:/tmp/playground-worker/
limactl shell --workdir=/tmp/playground-worker devplaygrounds-execution sudo bash provision.sh
```

Lima is currently installed locally at `/Users/nk/.local/opt/devplaygrounds-lima/bin/limactl`; use that executable if it is not on PATH. The initial Homebrew bottle download stalled, so the official 2.3.0 release archive was used. The VM has 2 CPUs, 3 GiB RAM, a 12 GiB virtual disk, no container runtime, and no host-directory mounts. Transfer only worker sources/configuration into it; do not share the project root, environment files, or credentials. The pinned Ubuntu image/package may eventually leave upstream mirrors; update pins deliberately and repeat the spike rather than silently falling back.

Re-run checks or compile a file (source goes through stdin, not argv):

```sh
limactl shell --workdir=/tmp/playground-worker devplaygrounds-execution sudo env CC=gcc-14 SANDBOX_INTEGRATION=1 go test -count=1 -v ./...
limactl shell --workdir=/tmp devplaygrounds-execution sudo playground-compile < example.cpp
limactl stop devplaygrounds-execution
```

On macOS, `go test ./...` explicitly skips the privileged integration test. Its passing status does not establish sandbox correctness. Provisioning requires Linux root to create namespaces, bind mounts, and systemd services; submitted compiler processes run as mapped UID/GID 65534 with capabilities dropped. This spike must stay local and must not expose a root command runner to browsers.

## Compile profile

| Resource | Bound |
| --- | --- |
| Source | 65,536 bytes |
| Combined captured output | 65,536 bytes; overflow kills the service group |
| Aggregate CPU | 10 seconds, sampled every 20 ms; one-core quota |
| Wall clock | 20-second independent systemd deadline; 25-second client watchdog |
| Aggregate memory / swap | 512 MiB / zero swap |
| Processes/threads | 32 in the service cgroup |
| Writable workspace | 64 MiB tmpfs, 1,024 inodes; removed with the sandbox |
| Per-file size | 32 MiB |

The per-process 15-second CPU limit is a backup, not aggregate accounting. CPU enforcement may overshoot by a scheduling/polling interval; the independent wall deadline still applies if the Go supervisor dies. Read-only toolchain mounts expose `/usr`, `/lib`, `/bin`, and the loader cache, not the host root or home. The source file is the only per-run bind mount. No proc/sysfs mounts or network connectivity are supplied. Compiler output artifacts remain inside the disposable workspace.

`SUCCESS` means compilation succeeded, not that the submitted program ran. Other spike outcomes are `COMPILE_ERROR`, `OUTPUT_LIMIT`, `TIMEOUT`, `CANCELLED`, `INVALID_SOURCE`, and `INFRASTRUCTURE_ERROR`. Precise memory/process-limit diagnosis and application lifecycle mapping belong to later tickets. JSON diagnostics are raw bounded compiler data, not trusted HTML or terminal commands.

## Verification and limits

The Linux integration suite covers a real iostream compile, compiler errors, denied host-secret includes, an output flood, a CPU-intensive compile deadline, and absence of staged source/cgroup leftovers after each case. Cleanup failures return infrastructure errors rather than successful completion. CPU and memory fields are samples before service teardown, not exact final accounting or benchmark guarantees.

Initial measured iostream compile: 346 ms wall time, approximately 0.321 CPU seconds, sampled memory peak 120,152,064 bytes. These are one local observation, not production sizing evidence. Direct trusted probes under the same nsjail configuration confirmed UID 65534, inaccessible host secrets/home/proc, a 64 MiB workspace, read-only toolchain, and a network connection rejected as unreachable. These probes do not replace hostile runtime integration tests. Detailed runtime/PTY behavior, full resource stress calibration, worker SIGKILL recovery of staged source files, interactive two-minute profiles, and AWS remain ticket 02/later verification. The systemd deadline contains compiler descendants if the CLI is killed; source staging cleanup after an uncatchable worker kill still needs recovery design.
