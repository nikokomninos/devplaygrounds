package main_test

import (
	"bufio"
	"encoding/base64"
	"encoding/json"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
)

func TestSessionStopAndCrash(t *testing.T) {
	if os.Getenv("SANDBOX_INTEGRATION") != "1" {
		t.Skip("requires provisioned Linux")
	}

	for _, crash := range []bool{false, true} {
		t.Run(map[bool]string{false: "stop", true: "worker crash"}[crash], func(t *testing.T) {
			cmd := exec.Command("/usr/local/bin/playground-compile", "--session")
			input, _ := cmd.StdinPipe()
			output, _ := cmd.StdoutPipe()
			cmd.Stderr = os.Stderr

			if err := cmd.Start(); err != nil {
				t.Fatal(err)
			}

			defer cmd.Process.Kill()
			writer := json.NewEncoder(input)
			writer.Encode(map[string]any{"source": "#include <unistd.h>\n#include <signal.h>\n#include <cstdio>\nint main(){signal(SIGINT,SIG_IGN);if(fork()==0){setsid();for(;;)pause();}puts(\"READY\");fflush(stdout);for(;;)pause();}"})
			scanner := bufio.NewScanner(output)
			outcome := ""

			for scanner.Scan() {
				var event struct{ Type, Outcome, Data string }
				json.Unmarshal(scanner.Bytes(), &event)

				data, _ := base64.StdEncoding.DecodeString(event.Data)

				if event.Type == "output" && strings.Contains(string(data), "READY") {
					if crash {
						groups, _ := filepath.Glob("/sys/fs/cgroup/system.slice/playground-session-*.service")

						if len(groups) != 1 {
							t.Fatalf("unexpected groups %v", groups)
						}

						if err := exec.Command("systemctl", "kill", "--kill-whom=main", "--signal=KILL", filepath.Base(groups[0])).Run(); err != nil {
							t.Fatal(err)
						}
					} else {
						writer.Encode(map[string]string{"type": "stop"})
					}
				}

				if event.Type == "result" {
					outcome = event.Outcome
				}
			}

			if err := cmd.Wait(); err != nil {
				t.Fatal(err)
			}

			want := "CANCELLED"
			if crash {
				want = "INFRASTRUCTURE_ERROR"
			}

			if outcome != want {
				t.Fatalf("got %s want %s", outcome, want)
			}

			if files, _ := filepath.Glob("/run/devplaygrounds/*"); len(files) > 0 {
				t.Fatalf("workspace leak %v", files)
			}

			if groups, _ := filepath.Glob("/sys/fs/cgroup/system.slice/playground-session-*.service"); len(groups) > 0 {
				t.Fatalf("group leak %v", groups)
			}
		})
	}
}
