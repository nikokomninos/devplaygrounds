package main_test

import (
	"bufio"
	"encoding/json"
	"os"
	"os/exec"
	"testing"
	"time"
)

// Opt in separately because this verifies the actual two-minute wall deadline.
func TestSessionWallDeadline(t *testing.T) {
	checkWallDeadline(t, "cpp", "#include <unistd.h>\nint main(){for(;;)pause();}")
}

func TestPythonWallDeadline(t *testing.T) {
	checkWallDeadline(t, "python", "import time\ntime.sleep(200)\n")
}

func TestJavaScriptWallDeadline(t *testing.T) {
	checkWallDeadline(t, "javascript", "setInterval(()=>{},1000);\n")
}

func checkWallDeadline(t *testing.T, language, source string) {
	t.Helper()

	if os.Getenv("SANDBOX_WALL_TEST") != "1" {
		t.Skip("set SANDBOX_WALL_TEST=1 in Linux")
	}

	cmd := exec.Command("/usr/local/bin/playground-compile", "--session")
	input, _ := cmd.StdinPipe()
	output, _ := cmd.StdoutPipe()

	if err := cmd.Start(); err != nil {
		t.Fatal(err)
	}

	defer cmd.Process.Kill()
	json.NewEncoder(input).Encode(map[string]string{"language": language, "source": source})
	started := time.Now()
	outcome := ""
	scanner := bufio.NewScanner(output)

	for scanner.Scan() {
		var event struct{ Type, Outcome string }
		json.Unmarshal(scanner.Bytes(), &event)

		if event.Type == "running" {
			started = time.Now()
		}

		if event.Type == "result" {
			outcome = event.Outcome
		}
	}

	if err := cmd.Wait(); err != nil {
		t.Fatal(err)
	}

	if elapsed := time.Since(started); outcome != "TIMEOUT" || elapsed < 119*time.Second || elapsed > 125*time.Second {
		t.Fatalf("outcome=%s elapsed=%s", outcome, elapsed)
	}
}
