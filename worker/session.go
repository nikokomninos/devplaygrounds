//go:build linux

// Interactive sessions use JSON lines externally and a fresh PTY internally.
package main

import (
	"bufio"
	"context"
	"crypto/rand"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"syscall"
	"time"

	"github.com/creack/pty"
)

type sessionRequest struct {
	Language  string   `json:"language"`
	Source    string   `json:"source"`
	Arguments []string `json:"arguments"`
	Type      string   `json:"type"`
	Data      string   `json:"data"`
	Rows      uint16   `json:"rows"`
	Cols      uint16   `json:"cols"`
}

// Pipes inherited from systemd are blocking; duplicate a nonblocking descriptor
// so a slow reader cannot suspend resource supervision indefinitely.
type sessionOutput struct{ file *os.File }

func newSessionOutput() (*sessionOutput, error) {
	fd, err := syscall.Dup(1)

	if err != nil {
		return nil, err
	}

	if err := syscall.SetNonblock(fd, true); err != nil {
		syscall.Close(fd)

		return nil, err
	}

	return &sessionOutput{file: os.NewFile(uintptr(fd), "session-output")}, nil
}

func (output *sessionOutput) Write(data []byte) (int, error) {
	if err := output.file.SetWriteDeadline(time.Now().Add(100 * time.Millisecond)); err != nil {
		return 0, err
	}

	return output.file.Write(data)
}

// sessionCommand is root-only VM tooling; it is not a public command runner.
func sessionCommand(args []string) int {
	if args[0] == "--serve" && len(args) == 1 {
		return serveWorker()
	}

	if os.Geteuid() != 0 {
		return 1
	}

	if args[0] == "--session" && len(args) == 1 {
		target, err := newSessionOutput()

		if err != nil {
			return 1
		}

		defer target.file.Close()
		var id [12]byte

		if _, err := rand.Read(id[:]); err != nil {
			return 1
		}

		name := hex.EncodeToString(id[:])
		cmd := exec.Command("/usr/bin/systemd-run", "--quiet", "--wait", "--pipe",
			"--setenv=GORACE=atexit_sleep_ms=0",
			"--unit=playground-session-"+name,
			"--property=RuntimeMaxSec=145s", "--property=MemoryMax=512M", "--property=MemorySwapMax=0",
			"--property=TasksMax=32", "--property=CPUQuota=100%", "--property=KillMode=control-group",
			"--property=TimeoutStopSec=1s", "--property=SendSIGKILL=yes",
			"--property=ExecStopPost=/usr/local/bin/playground-compile --cleanup "+name,
			"/usr/local/bin/playground-compile", "--session-inner", name)
		cmd.Stdin, cmd.Stderr = os.Stdin, os.Stderr
		output, err := cmd.StdoutPipe()

		if err != nil {
			return 1
		}

		if err := cmd.Start(); err != nil {
			return 1
		}

		var final []byte
		lines := bufio.NewScanner(output)

		for lines.Scan() {
			line := append([]byte(nil), lines.Bytes()...)
			var event struct {
				Type string `json:"type"`
			}

			if json.Unmarshal(line, &event) != nil {
				_ = cmd.Process.Kill()

				return 1
			}

			if event.Type == "result" {
				final = line
			} else {
				if _, err := fmt.Fprintln(target, string(line)); err != nil {
					_ = exec.Command("systemctl", "stop", "playground-session-"+name+".service").Run()
					_ = cmd.Wait()

					return 1
				}
			}
		}

		// A final outcome is acknowledged only after systemd has killed descendants
		// and ExecStopPost has removed the mounted source/binary workspace.
		waitErr := cmd.Wait()
		serviceResult, _ := exec.Command("/usr/bin/systemctl", "show", "--property=Result", "--value", "playground-session-"+name+".service").Output()
		_ = exec.Command("/usr/bin/systemctl", "reset-failed", "playground-session-"+name+".service").Run()

		if _, err := os.Stat(filepath.Join("/run/devplaygrounds", name)); !os.IsNotExist(err) {
			return 1
		}

		if waitErr != nil || lines.Err() != nil || len(final) == 0 {
			outcome := "INFRASTRUCTURE_ERROR"

			if strings.TrimSpace(string(serviceResult)) == "oom-kill" {
				outcome = "RESOURCE_LIMIT"
			}

			json.NewEncoder(target).Encode(map[string]string{"type": "result", "outcome": outcome})

			return 0
		}

		if _, err := fmt.Fprintln(target, string(final)); err != nil {
			return 1
		}

		return 0
	}

	if len(args) != 2 || !regexp.MustCompile(`^[a-f0-9]{24}$`).MatchString(args[1]) {
		return 1
	}

	work := filepath.Join("/run/devplaygrounds", args[1])

	if args[0] == "--cleanup" {
		if _, err := os.Stat(work); os.IsNotExist(err) {
			return 0
		}

		if err := syscall.Unmount(work, 0); err != nil && err != syscall.EINVAL {
			return 1
		}

		if err := os.RemoveAll(work); err != nil {
			return 1
		}

		return 0
	}

	if args[0] != "--session-inner" {
		return 1
	}

	if err := runSession(work); err != nil {
		if target, writeErr := newSessionOutput(); writeErr == nil {
			json.NewEncoder(target).Encode(map[string]string{"type": "result", "outcome": "INFRASTRUCTURE_ERROR", "detail": "Session setup or supervision failed."})
			target.file.Close()
		}
		fmt.Fprintln(os.Stderr, err)

		return 1
	}

	return 0
}

// runSession is supervised by systemd, including crash-independent mount cleanup.
// Input is bounded JSON, output is base64 PTY bytes, and EOF cancels execution.
func runSession(work string) error {
	scanner := bufio.NewScanner(os.Stdin)
	scanner.Buffer(make([]byte, 4096), 512*1024)

	if !scanner.Scan() {
		return fmt.Errorf("missing session request")
	}

	var request sessionRequest

	if err := json.Unmarshal(scanner.Bytes(), &request); err != nil {
		return err
	}

	filename := "main.cpp"
	if request.Language == "python" {
		filename = "main.py"
		checkContext, checkCancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer checkCancel()
		version, err := exec.CommandContext(checkContext, "/opt/devplaygrounds/python/3.14.10/bin/python3.14", "-I", "-S", "--version").Output()

		if err != nil || strings.TrimSpace(string(version)) != "Python 3.14.10" {
			return fmt.Errorf("expected CPython 3.14.10; provision the pinned runtime")
		}
	} else if request.Language == "javascript" {
		filename = "main.mjs"
		checkContext, checkCancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer checkCancel()
		versionCommand := exec.CommandContext(checkContext, "/opt/devplaygrounds/node/26.14.0/bin/node", "--version")
		versionCommand.Env = []string{"PATH=/usr/bin:/bin", "LANG=C"}

		version, err := versionCommand.Output()

		if err != nil || strings.TrimSpace(string(version)) != "v26.14.0" {
			return fmt.Errorf("expected Node.js 26.14.0; provision the pinned runtime")
		}
	} else if request.Language != "" && request.Language != "cpp" {
		return fmt.Errorf("unsupported execution language")
	}

	if len(request.Source) > 65536 || len(request.Arguments) > 64 {
		return fmt.Errorf("invalid request size")
	}

	argumentBytes := 0

	for _, value := range request.Arguments {
		argumentBytes += len(value)

		if strings.ContainsRune(value, 0) {
			return fmt.Errorf("null argument")
		}
	}

	if argumentBytes > 4096 {
		return fmt.Errorf("arguments too large")
	}

	if err := os.MkdirAll(work, 0711); err != nil {
		return err
	}

	if err := syscall.Mount("tmpfs", work, "tmpfs", syscall.MS_NOSUID|syscall.MS_NODEV, "size=67108864,nr_inodes=1024,uid=65534,gid=65534,mode=0700"); err != nil {
		return err
	}

	if err := os.WriteFile(filepath.Join(work, filename), []byte(request.Source), 0644); err != nil {
		return err
	}

	target, err := newSessionOutput()

	if err != nil {
		return err
	}

	defer target.file.Close()
	encode := json.NewEncoder(target)
	remaining := outputLimit
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	controls := make(chan sessionRequest, 8)

	go func() {
		defer cancel()

		for scanner.Scan() {
			var control sessionRequest

			if json.Unmarshal(scanner.Bytes(), &control) != nil {
				return
			}

			select {
			case controls <- control:
			case <-ctx.Done():
				return
			}
		}
	}()

	// The only shared mount is this session's size-bounded tmpfs, never the host root.
	outcome := "SUCCESS"
	if request.Language == "" || request.Language == "cpp" {
		compile := exec.Command("/usr/local/bin/nsjail", "--config", "/etc/devplaygrounds/compile.cfg", "--log", "/dev/null", "--bindmount", work+":/session", "--", "/usr/bin/g++-14", "-std=c++23", "-O0", "-fdiagnostics-color=never", "/session/main.cpp", "-o", "/session/program")
		outcome, err = sessionPhase(ctx, compile, false, &remaining, encode, controls, nil)

		if err != nil {
			return err
		}
	}

	if outcome == "SUCCESS" {
		unit := "playground-session-" + filepath.Base(work) + ".service"

		tasksMax := "TasksMax=16"

		if request.Language == "javascript" {
			tasksMax = "TasksMax=32"
		}

		if err := exec.Command("/usr/bin/systemctl", "set-property", "--runtime", unit, "MemoryMax=256M", tasksMax).Run(); err != nil {
			return err
		}

		run := exec.Command("/usr/local/bin/nsjail", "--config", "/etc/devplaygrounds/run.cfg", "--log", "/dev/null", "--bindmount_ro", work+":/session")

		if request.Language == "javascript" {
			// V8 reserves code space beyond the separately enforced physical-memory budget.
			run.Args = append(run.Args, "--rlimit_as", "4096")
		}

		run.Args = append(run.Args, "--", "/usr/local/libexec/playground-terminal")

		if request.Language == "python" {
			run.Args = append(run.Args, "/opt/devplaygrounds/python/3.14.10/bin/python3.14", "-I", "-S", "-B", "-u", "-X", "utf8", "/session/main.py")
		} else if request.Language == "javascript" {
			run.Args = append(run.Args, "/opt/devplaygrounds/node/26.14.0/bin/node", "--no-global-search-paths", "/session/main.mjs")
		} else {
			run.Args = append(run.Args, "/session/program")
		}

		run.Args = append(run.Args, request.Arguments...)
		if request.Rows == 0 {
			request.Rows = 24
		}
		if request.Cols == 0 {
			request.Cols = 80
		}

		if request.Rows > 200 || request.Cols > 500 {
			return fmt.Errorf("invalid terminal dimensions")
		}

		outcome, err = sessionPhase(ctx, run, true, &remaining, encode, controls, &pty.Winsize{Rows: request.Rows, Cols: request.Cols})
	}

	if err != nil {
		return err
	}

	return encode.Encode(map[string]string{"type": "result", "outcome": outcome})
}

// sessionPhase owns all PTY access and event writes; reader goroutines only queue bytes.
func sessionPhase(ctx context.Context, cmd *exec.Cmd, interactive bool, remaining *int, encode *json.Encoder, controls <-chan sessionRequest, size *pty.Winsize) (string, error) {
	data, err := os.ReadFile("/proc/self/cgroup")

	if err != nil {
		return "", err
	}

	parent := strings.TrimSpace(strings.TrimPrefix(string(data), "0::"))
	name := "compile"
	if interactive {
		name = "run"
	}
	group := filepath.Join("/sys/fs/cgroup", parent, "sandbox-"+name)

	if err := os.Mkdir(group, 0755); err != nil {
		return "", err
	}

	defer os.Remove(group)
	groupFD, err := os.Open(group)

	if err != nil {
		return "", err
	}

	defer groupFD.Close()
	// clone3 places nsjail in its group before it can fork; coordinator CPU is excluded.
	cmd.SysProcAttr = &syscall.SysProcAttr{UseCgroupFD: true, CgroupFD: int(groupFD.Fd())}
	cmd.Env = []string{"PATH=/usr/bin:/bin", "LANG=C", "TERM=xterm-256color"}
	var reader io.ReadCloser
	var terminal *os.File
	input := make(chan []byte, 4)
	inputBytes := 0

	if interactive {
		terminal, err = pty.StartWithSize(cmd, size)
		reader = terminal
	} else {
		reader, err = cmd.StdoutPipe()
		cmd.Stderr = cmd.Stdout

		if err == nil {
			err = cmd.Start()
		}
	}

	if err != nil {
		return "", err
	}

	if interactive {
		if err := encode.Encode(map[string]any{"type": "running", "runtime_seconds": 120}); err != nil {
			_ = cmd.Process.Kill()

			return "", err
		}
	}

	defer reader.Close()
	defer cmd.Process.Kill()

	if terminal != nil {
		go func() {
			for data := range input {
				if _, err := terminal.Write(data); err != nil {
					return
				}
			}
		}()
	}

	defer close(input)
	chunks := make(chan []byte, 8)
	readDone := make(chan struct{})
	defer close(readDone)

	go func() {
		defer close(chunks)
		buffer := make([]byte, 4096)

		for {
			n, err := reader.Read(buffer)

			if n > 0 {
				select {
				case chunks <- append([]byte(nil), buffer[:n]...):
				case <-readDone:
					return
				}
			}

			if err != nil {
				return
			}
		}
	}()

	deadline := 20 * time.Second
	if interactive {
		deadline = 120 * time.Second
	}
	clock := time.NewTimer(deadline)
	defer clock.Stop()
	usage := time.NewTicker(20 * time.Millisecond)
	defer usage.Stop()
	// This fresh group starts at zero; count startup work as part of the phase.
	if sessionCPU(group) < 0 {
		return "", fmt.Errorf("cgroup CPU accounting unavailable")
	}
	outcome := ""
	cancelled := ctx.Done()
	stop := func(reason string) {
		if outcome == "" {
			outcome = reason
			_ = cmd.Process.Signal(syscall.SIGKILL)
		}
	}

	waited := make(chan error, 1)

	for {
		select {
		case data, ok := <-chunks:
			if !ok {
				chunks = nil
				// EOF does not mean the program exited; keep supervising while Wait blocks.
				go func() { waited <- cmd.Wait() }()
				continue
			}

			if len(data) > *remaining {
				data = data[:*remaining]
				stop("OUTPUT_LIMIT")
			}

			*remaining -= len(data)
			kind := "diagnostics"
			if interactive {
				kind = "output"
			}

			if len(data) > 0 {
				if err := encode.Encode(map[string]string{"type": kind, "data": base64.StdEncoding.EncodeToString(data)}); err != nil {
					return "", err
				}
			}

		case err := <-waited:
			if outcome != "" {
				return outcome, nil
			}
			if err != nil {
				if interactive {
					return "RUNTIME_ERROR", nil
				}

				return "COMPILE_ERROR", nil
			}

			return "SUCCESS", nil

		case control := <-controls:
			switch control.Type {
			case "stop":
				stop("CANCELLED")
			case "input":
				if terminal != nil {
					data, err := base64.StdEncoding.DecodeString(control.Data)

					if err != nil || len(data) > 4096 {
						stop("CANCELLED")
						continue
					}

					// Count every transport together; switching connections cannot reset the budget.
					inputBytes += len(data)

					if inputBytes > 65536 {
						stop("INPUT_LIMIT")
						continue
					}

					// A program that never reads must not block Stop or deadline handling.
					select {
					case input <- data:
					default:
						stop("INPUT_LIMIT")
					}
				}
			case "resize":
				if terminal != nil && control.Rows > 0 && control.Rows <= 200 && control.Cols > 0 && control.Cols <= 500 {
					if err := pty.Setsize(terminal, &pty.Winsize{Rows: control.Rows, Cols: control.Cols}); err != nil {
						stop("INFRASTRUCTURE_ERROR")
						continue
					}

					if err := encode.Encode(map[string]any{"type": "resize", "rows": control.Rows, "cols": control.Cols}); err != nil {
						return "", err
					}
				}
			}

		case <-cancelled:
			stop("CANCELLED")
			cancelled = nil
		case <-clock.C:
			stop("TIMEOUT")
		case <-usage.C:
			limit := int64(10_000_000)
			if interactive {
				limit = 2_000_000
			}

			current := sessionCPU(group)

			if current < 0 {
				stop("INFRASTRUCTURE_ERROR")
			}

			if current >= limit {
				stop("TIMEOUT")
			}
		}
	}

}

// CPU is cumulative for the sandbox and descendants, excluding the coordinator.
func sessionCPU(group string) int64 {
	data, err := os.ReadFile(filepath.Join(group, "cpu.stat"))

	if err != nil {
		return -1
	}
	fields := strings.Fields(string(data))

	for i := 0; i+1 < len(fields); i += 2 {
		if fields[i] == "usage_usec" {
			value, _ := strconv.ParseInt(fields[i+1], 10, 64)

			return value
		}
	}

	return -1
}
