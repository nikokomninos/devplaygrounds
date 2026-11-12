package main_test

import (
	"fmt"
	"os"
	"os/exec"
	"runtime"
	"testing"
)

// Session entry points execute the installed binary, so refresh it from the
// current checkout before every privileged test run rather than testing stale code.
func TestMain(tests *testing.M) {
	os.Setenv("GORACE", "atexit_sleep_ms=0")

	if runtime.GOOS == "linux" && (os.Getenv("SANDBOX_INTEGRATION") == "1" || os.Getenv("SANDBOX_WALL_TEST") == "1") {
		// Cleanup assertions require exclusive use of this disposable execution VM.
		if exec.Command("systemctl", "is-active", "--quiet", "playground-worker").Run() == nil {
			fmt.Fprintln(os.Stderr, "Stop playground-worker before running sandbox integration tests.")

			os.Exit(1)
		}

		for _, args := range [][]string{
			{"go", "build", "-race", "-o", "/usr/local/bin/playground-compile", "."},
			{"gcc-14", "-O2", "-Wall", "-Wextra", "-Werror", "support/terminal.c", "-o", "/usr/local/libexec/playground-terminal"},
			{"install", "-m644", "run.cfg", "/etc/devplaygrounds/run.cfg"},
		} {
			command := exec.Command(args[0], args[1:]...)
			command.Stdout, command.Stderr = os.Stdout, os.Stderr

			if command.Run() != nil {
				os.Exit(1)
			}
		}
	}

	os.Exit(tests.Run())
}
