package main_test

import (
	"encoding/json"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
)

// These exercise the command, real GCC, namespaces, and systemd cgroups on Linux.
func TestCompilation(t *testing.T) {
	if runtime.GOOS != "linux" || os.Getenv("SANDBOX_INTEGRATION") != "1" {
		t.Skip("requires the provisioned Linux VM, root, and SANDBOX_INTEGRATION=1")
	}

	binary := filepath.Join(t.TempDir(), "compile")

	if output, err := exec.Command("go", "build", "-o", binary, ".").CombinedOutput(); err != nil {
		t.Fatalf("build: %v\n%s", err, output)
	}

	// constexpr burns compiler CPU without ever executing the submitted program.
	slow := "constexpr int burn(int n) { for (int i=0;i<200000;++i) n=(n+i)%100003; return n; }\n"

	for i := 0; i < 200; i++ {
		slow += fmt.Sprintf("constexpr int value%d = burn(%d);\n", i, i)
	}

	for _, tc := range []struct{ name, source, outcome, diagnostic string }{
		{"success", "#include <iostream>\nint main() { std::cout << 42; }", "SUCCESS", ""},
		{"compile error", "int main( {", "COMPILE_ERROR", "error:"},
		{"host secret hidden", "#include \"/etc/shadow\"\nint main(){}", "COMPILE_ERROR", "No such file"},
		{"output flood", strings.Repeat("#warning bounded-output\n", 2000), "OUTPUT_LIMIT", "bounded-output"},
		{"cpu deadline", slow, "TIMEOUT", ""},
	} {
		t.Run(tc.name, func(t *testing.T) {
			cmd := exec.Command(binary)
			cmd.Stdin = strings.NewReader(tc.source)
			output, err := cmd.Output()

			if err != nil {
				t.Fatalf("command: %v\n%s", err, output)
			}

			var result struct{ Outcome, Diagnostics string }

			if err := json.Unmarshal(output, &result); err != nil {
				t.Fatal(err, string(output))
			}

			if result.Outcome != tc.outcome || !strings.Contains(result.Diagnostics, tc.diagnostic) {
				t.Fatalf("unexpected result: %s", output)
			}

			if len(result.Diagnostics) > 65536 {
				t.Fatal("unbounded diagnostics")
			}

			if files, _ := filepath.Glob("/tmp/playground-compile-*"); len(files) != 0 {
				t.Fatalf("source staging files remain: %v", files)
			}

			// Checking the whole group catches descendants left after the supervisor exits.
			if groups, _ := filepath.Glob("/sys/fs/cgroup/system.slice/playground-compile-*.service"); len(groups) != 0 {
				t.Fatalf("execution groups remain: %v", groups)
			}
		})
	}
}
