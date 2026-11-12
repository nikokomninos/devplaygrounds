// The compilation spike reads source from stdin and returns bounded JSON results.
// It requires a provisioned Linux VM; it never executes the resulting program.
package main

import (
	"bytes"
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"os"
	"os/exec"
	"os/signal"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"
	"sync"
	"syscall"
	"time"
)

const outputLimit = 65536

type result struct {
	Outcome     string `json:"outcome"`
	Diagnostics string `json:"diagnostics"`
	WallMS      int64  `json:"wall_ms"`
	// Samples can miss the final interval before systemd removes the cgroup.
	SampledCPUUsec     int64  `json:"sampled_cpu_usec"`
	SampledMemoryBytes int64  `json:"sampled_memory_bytes"`
	Toolchain          string `json:"toolchain"`
}

// Keep draining after overflow so a pipe cannot deadlock while the group is killed.
type boundedOutput struct {
	sync.Mutex
	buffer   bytes.Buffer
	exceeded bool
	stop     func()
}

func (o *boundedOutput) Write(p []byte) (int, error) {
	o.Lock()
	defer o.Unlock()
	n := len(p)
	remaining := outputLimit - o.buffer.Len()

	if len(p) > remaining {
		p = p[:remaining]

		if !o.exceeded {
			o.exceeded = true
			// Do not block the pipe reader while systemd terminates the producer.
			go o.stop()
		}
	}

	o.buffer.Write(p)

	return n, nil
}

func main() {
	if len(os.Args) > 1 {
		os.Exit(sessionCommand(os.Args[1:]))
	}

	// Catchable shutdown signals terminate compiler descendants before reporting.
	ctx, cancel := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer cancel()
	r, err := compile(ctx, os.Stdin)

	if err != nil {
		r.Outcome = "INFRASTRUCTURE_ERROR"
		r.Diagnostics = err.Error()
	}

	if err := json.NewEncoder(os.Stdout).Encode(r); err != nil {
		os.Exit(1)
	}
}

// compile requires Linux root, systemd, and the provisioned sandbox configuration.
// It reads at most 64 KiB of source, runs only GCC, and returns bounded outcomes
// plus sampled resource usage. Setup or unconfirmed cleanup returns an error.
// Its transient cgroup and source staging directory are removed before return.
func compile(ctx context.Context, input io.Reader) (r result, err error) {
	if runtime.GOOS != "linux" || os.Geteuid() != 0 {
		return r, fmt.Errorf("run inside the provisioned Linux VM as root")
	}

	// Read one extra byte to detect oversized source without buffering the stream.
	source, err := io.ReadAll(io.LimitReader(input, 65537))

	if err != nil {
		return r, err
	}

	if len(source) > 65536 {
		r.Outcome = "INVALID_SOURCE"

		return r, nil
	}

	version, err := exec.Command("/usr/bin/g++-14", "-dumpfullversion").Output()

	if err != nil || strings.TrimSpace(string(version)) != "14.2.0" {
		return r, fmt.Errorf("expected GCC 14.2.0; provision the pinned toolchain")
	}

	r.Toolchain = "gcc-14.2.0-c++23-linux-" + runtime.GOARCH
	work, err := os.MkdirTemp("", "playground-compile-")

	if err != nil {
		return r, err
	}

	unit := ""
	// Named return values let cleanup failures override an otherwise successful run.
	defer func() {
		if unit != "" {
			stopErr := exec.Command("/usr/bin/systemctl", "stop", unit).Run()

			// A completed successful transient service may already be unloaded.
			if stopErr != nil {
				state, _ := exec.Command("/usr/bin/systemctl", "show", "--property=LoadState", "--value", unit).Output()

				if strings.TrimSpace(string(state)) != "not-found" {
					err = fmt.Errorf("could not confirm sandbox termination: %w", stopErr)
				}
			}

			group := filepath.Join("/sys/fs/cgroup/system.slice", unit)

			if _, statErr := os.Stat(group); !os.IsNotExist(statErr) {
				err = fmt.Errorf("sandbox resource group cleanup was not confirmed")
			}

			_ = exec.Command("/usr/bin/systemctl", "reset-failed", unit).Run()
		}

		if removeErr := os.RemoveAll(work); removeErr != nil {
			err = fmt.Errorf("source staging cleanup failed: %w", removeErr)
		}
	}()

	// The mapped sandbox UID must traverse this directory to bind the source file.
	if err := os.Chmod(work, 0711); err != nil {
		return r, err
	}

	file := filepath.Join(work, "main.cpp")

	if err := os.WriteFile(file, source, 0644); err != nil {
		return r, err
	}

	var id [12]byte

	if _, err := rand.Read(id[:]); err != nil {
		return r, err
	}

	unit = "playground-compile-" + hex.EncodeToString(id[:]) + ".service"
	// Kill requests can race a completed unit; synchronous cleanup above is final.
	stop := func() { _ = exec.Command("/usr/bin/systemctl", "kill", "--signal=KILL", "--kill-whom=all", unit).Run() }
	output := &boundedOutput{stop: stop}
	// systemd limits the whole compiler tree even if the Go supervisor disappears.
	args := []string{
		"--quiet", "--wait", "--pipe", "--unit=" + unit,
		"--property=RuntimeMaxSec=20s", "--property=MemoryMax=512M",
		"--property=MemorySwapMax=0", "--property=TasksMax=32",
		"--property=CPUQuota=100%", "--property=KillMode=control-group",
		"--property=TimeoutStopSec=1s", "--property=SendSIGKILL=yes",
		"/usr/local/bin/nsjail", "--config", "/etc/devplaygrounds/compile.cfg",
		"--log", "/dev/null",
		"--bindmount_ro", file + ":/work/main.cpp", "--",
		"/usr/bin/g++-14", "-std=c++23", "-O0", "-fdiagnostics-color=never",
		"/work/main.cpp", "-o", "/work/program",
	}

	cmd := exec.Command("/usr/bin/systemd-run", args...)
	// Never inherit worker credentials or user-controlled compiler environment flags.
	cmd.Env = []string{"PATH=/usr/bin:/bin", "LANG=C"}
	cmd.Stdout, cmd.Stderr = output, output
	started := time.Now()

	if err := cmd.Start(); err != nil {
		return r, err
	}

	done := make(chan error, 1)
	// Wait in parallel so output, cancellation, and resource checks keep progressing.
	go func() { done <- cmd.Wait() }()
	ticker := time.NewTicker(20 * time.Millisecond)
	defer ticker.Stop()
	deadline := time.NewTimer(25 * time.Second)
	defer deadline.Stop()
	group := filepath.Join("/sys/fs/cgroup/system.slice", unit)
	timedOut := false
	cancelled := ctx.Done()

	for {
		select {
		case err := <-done:
			r.WallMS = time.Since(started).Milliseconds()
			r.Diagnostics = strings.ToValidUTF8(output.buffer.String(), "?")

			switch {
			case output.exceeded:
				r.Outcome = "OUTPUT_LIMIT"

			case timedOut:
				r.Outcome = "TIMEOUT"

			case ctx.Err() != nil:
				r.Outcome = "CANCELLED"

			case err == nil:
				r.Outcome = "SUCCESS"

			case strings.Contains(r.Diagnostics, "error:"):
				// shortcut: classify GCC text here; use structured limit outcomes during job integration.
				r.Outcome = "COMPILE_ERROR"

			default:
				return r, fmt.Errorf("sandbox failed; inspect VM service logs")
			}

			return r, nil

		case <-ticker.C:
			if ctx.Err() != nil {
				stop()
			}

			// Cgroup usage includes GCC's children; per-process rlimits cannot sum them.
			if data, err := os.ReadFile(filepath.Join(group, "cpu.stat")); err == nil {
				for _, line := range strings.Split(string(data), "\n") {
					if strings.HasPrefix(line, "usage_usec ") {
						r.SampledCPUUsec, _ = strconv.ParseInt(strings.TrimPrefix(line, "usage_usec "), 10, 64)
					}
				}
			}

			if data, err := os.ReadFile(filepath.Join(group, "memory.peak")); err == nil {
				r.SampledMemoryBytes, _ = strconv.ParseInt(strings.TrimSpace(string(data)), 10, 64)
			}

			if r.SampledCPUUsec >= 10_000_000 || time.Since(started) >= 20*time.Second {
				timedOut = true
				stop()
			}

		case <-cancelled:
			stop()
			// A closed context channel stays ready; disable it while waiting for teardown.
			cancelled = nil

		case <-deadline.C:
			// The extra margin detects stuck supervision after the service's own deadline.
			stop()
			_ = cmd.Process.Kill()
			<-done

			return r, fmt.Errorf("sandbox supervision timed out; inspect VM service state")
		}
	}
}
