//go:build linux

package main_test

import (
	"encoding/json"
	"os"
	"os/exec"
	"path/filepath"
	"syscall"
	"testing"
	"time"
)

func TestSlowOutputConsumerTerminatesSession(t *testing.T) {
	if os.Getenv("SANDBOX_INTEGRATION") != "1" {
		t.Skip("requires provisioned Linux")
	}

	cmd := exec.Command("/usr/local/bin/playground-compile", "--session")
	input, _ := cmd.StdinPipe()
	output, _ := cmd.StdoutPipe()
	defer output.Close()

	_, _, errno := syscall.Syscall(syscall.SYS_FCNTL, output.(*os.File).Fd(), syscall.F_SETPIPE_SZ, 4096)

	if errno != 0 {
		t.Fatal(errno)
	}

	if err := cmd.Start(); err != nil {
		t.Fatal(err)
	}

	defer cmd.Process.Kill()
	json.NewEncoder(input).Encode(map[string]string{"source": "#include <unistd.h>\nint main(){char b[60000]{};write(1,b,sizeof(b));for(;;){}}"})
	done := make(chan error, 1)
	go func() { done <- cmd.Wait() }()

	// Never consume output: both the producer and relay must fail closed.
	select {
	case <-done:
	case <-time.After(3 * time.Second):
		t.Fatal("slow reader blocked session supervision")
	}

	if files, _ := filepath.Glob("/run/devplaygrounds/*"); len(files) != 0 {
		t.Fatalf("workspace leak %v", files)
	}

	if groups, _ := filepath.Glob("/sys/fs/cgroup/system.slice/playground-session-*.service"); len(groups) != 0 {
		t.Fatalf("group leak %v", groups)
	}
}
