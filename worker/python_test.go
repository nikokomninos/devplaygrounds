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

// Python runs through the installed session interface and real containment.
func TestPythonSession(t *testing.T) {
	if os.Getenv("SANDBOX_INTEGRATION") != "1" {
		t.Skip("requires the provisioned Linux VM")
	}
	for _, tc := range []struct{ name, source, want, outcome string }{
		{"interactive", "import sys, json\nprint(json.dumps(sys.argv[1:], ensure_ascii=False))\nprint(input('Name? '))\n", `["Ada Lovelace", "", "你好"]`, "SUCCESS"},
		{"syntax", "if :\n", "SyntaxError", "RUNTIME_ERROR"},
		{"traceback", "raise ValueError('example')\n", "ValueError", "RUNTIME_ERROR"},
		{"imports", "import ssl, sqlite3, bz2, lzma, ctypes, decimal, hashlib, threading, subprocess\nprint('imports ok')\n", "imports ok", "SUCCESS"},
		{"scratch", "from pathlib import Path\np=Path('example.txt'); p.write_text('temporary'); print(p.read_text())\n", "temporary", "SUCCESS"},
		{"isolation", "from pathlib import Path\nimport socket\nassert not Path('/etc/passwd').exists()\nassert not Path('/proc/self/status').exists()\ntry: socket.create_connection(('1.1.1.1', 80), timeout=1)\nexcept OSError: print('network denied')\nelse: raise AssertionError('network available')\n", "network denied", "SUCCESS"},
		{"threads", "import threading, subprocess, sys\nt=threading.Thread(target=lambda: print('thread ok')); t.start(); t.join()\nsubprocess.run([sys.executable, '-I', '-S', '-c', 'print(123)'], check=True)\n", "123", "SUCCESS"},
		{"output", "while True: print('x'*4096)\n", "", "OUTPUT_LIMIT"},
		{"memory", "x=bytearray(600*1024*1024)\n", "", "RESOURCE_LIMIT"},
		{"scratch limit", "from pathlib import Path\ntry:\n for i in range(100): Path(str(i)).write_bytes(b'x'*1048576)\nexcept OSError: print('scratch bounded')\nelse: raise AssertionError('unbounded scratch')\n", "scratch bounded", "SUCCESS"},
		{"process limit", "import subprocess, sys\nchildren=[]\ntry:\n for i in range(32): children.append(subprocess.Popen([sys.executable,'-I','-S','-c','import time;time.sleep(30)']))\nexcept OSError: print('processes bounded')\nelse: raise AssertionError('unbounded processes')\n", "processes bounded", "SUCCESS"},
		{"cpu", "while True: pass\n", "", "TIMEOUT"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			cmd := exec.Command("/usr/local/bin/playground-compile", "--session")
			in, _ := cmd.StdinPipe()
			out, _ := cmd.StdoutPipe()
			cmd.Stderr = os.Stderr
			if err := cmd.Start(); err != nil {
				t.Fatal(err)
			}
			defer cmd.Process.Kill()
			defer in.Close()
			encoder := json.NewEncoder(in)
			encoder.Encode(map[string]any{"language": "python", "source": tc.source, "arguments": []string{"Ada Lovelace", "", "你好"}})
			scanner := bufio.NewScanner(out)
			var transcript strings.Builder
			outcome := ""
			for scanner.Scan() {
				var event struct{ Type, Data, Outcome string }
				if err := json.Unmarshal(scanner.Bytes(), &event); err != nil {
					t.Fatal(err)
				}
				if event.Type == "running" {
					encoder.Encode(map[string]string{"type": "input", "data": base64.StdEncoding.EncodeToString([]byte("Grace\n"))})
				}
				data, _ := base64.StdEncoding.DecodeString(event.Data)
				transcript.Write(data)
				if event.Type == "result" {
					outcome = event.Outcome
				}
			}
			if err := cmd.Wait(); err != nil {
				t.Fatal(err)
			}
			for _, pattern := range []string{"/run/devplaygrounds/*", "/sys/fs/cgroup/system.slice/playground-session-*.service"} {
				files, err := filepath.Glob(pattern)
				if err != nil || len(files) != 0 {
					t.Fatalf("cleanup failed: %v %v", files, err)
				}
			}

			if outcome != tc.outcome || !strings.Contains(transcript.String(), tc.want) {
				t.Fatalf("outcome %q, output %q", outcome, transcript.String())
			}
		})
	}
}

func TestPythonSessionControls(t *testing.T) {
	if os.Getenv("SANDBOX_INTEGRATION") != "1" {
		t.Skip("requires provisioned Linux")
	}
	for _, tc := range []struct{ name, source, input, outcome string }{
		{"stop", "import time\nprint('READY')\ntime.sleep(100)\n", "", "CANCELLED"},
		{"disconnect", "import time\nprint('READY')\ntime.sleep(100)\n", "", "CANCELLED"},
		{"interrupt", "import time\nprint('READY')\ntime.sleep(100)\n", "\x03", "RUNTIME_ERROR"},
		{"interrupt handler", "import signal\nsignal.signal(signal.SIGINT, lambda *_: print('HANDLED'))\nprint('READY')\ninput()\n", "\x03ok\n", "SUCCESS"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			cmd := exec.Command("/usr/local/bin/playground-compile", "--session")
			in, _ := cmd.StdinPipe()
			out, _ := cmd.StdoutPipe()
			cmd.Stderr = os.Stderr
			if err := cmd.Start(); err != nil {
				t.Fatal(err)
			}
			defer cmd.Process.Kill()
			defer in.Close()
			encoder := json.NewEncoder(in)
			encoder.Encode(map[string]string{"language": "python", "source": tc.source})
			scanner := bufio.NewScanner(out)
			outcome := ""
			var transcript strings.Builder
			sent := false
			for scanner.Scan() {
				var event struct{ Type, Data, Outcome string }
				if err := json.Unmarshal(scanner.Bytes(), &event); err != nil {
					t.Fatal(err)
				}
				data, _ := base64.StdEncoding.DecodeString(event.Data)
				transcript.Write(data)
				if !sent && strings.Contains(transcript.String(), "READY") {
					sent = true
					if tc.name == "disconnect" {
						in.Close()
					} else if tc.name == "stop" {
						encoder.Encode(map[string]string{"type": "stop"})
					} else {
						encoder.Encode(map[string]string{"type": "input", "data": base64.StdEncoding.EncodeToString([]byte(tc.input))})
					}
				}
				if event.Type == "result" {
					outcome = event.Outcome
				}
			}
			if err := cmd.Wait(); err != nil {
				t.Fatal(err)
			}
			for _, pattern := range []string{"/run/devplaygrounds/*", "/sys/fs/cgroup/system.slice/playground-session-*.service"} {
				files, err := filepath.Glob(pattern)
				if err != nil || len(files) != 0 {
					t.Fatalf("cleanup failed: %v %v", files, err)
				}
			}

			if outcome != tc.outcome {
				t.Fatalf("outcome %q output %q", outcome, transcript.String())
			}
			if tc.name == "interrupt handler" && !strings.Contains(transcript.String(), "HANDLED") {
				t.Fatal("handler not called", transcript.String())
			}
		})
	}
}
