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

// Exercise JavaScript through the installed session command and real sandbox.
func javascriptSession(t *testing.T, source, want, expectedOutcome string) {
	t.Helper()

	if os.Getenv("SANDBOX_INTEGRATION") != "1" {
		t.Skip("requires the provisioned Linux VM")
	}

	cmd := exec.Command("/usr/local/bin/playground-compile", "--session")
	input, err := cmd.StdinPipe()

	if err != nil {
		t.Fatal(err)
	}

	output, err := cmd.StdoutPipe()

	if err != nil {
		t.Fatal(err)
	}

	cmd.Stderr = os.Stderr

	if err := cmd.Start(); err != nil {
		t.Fatal(err)
	}

	defer cmd.Process.Kill()

	defer input.Close()

	if err := json.NewEncoder(input).Encode(map[string]any{"language": "javascript", "source": source, "arguments": []string{"Ada Lovelace", "", "你好"}}); err != nil {
		t.Fatal(err)
	}

	scanner := bufio.NewScanner(output)
	var transcript strings.Builder
	outcome := ""

	for scanner.Scan() {
		var event struct{ Type, Data, Outcome string }

		if err := json.Unmarshal(scanner.Bytes(), &event); err != nil {
			t.Fatal(err)
		}

		data, err := base64.StdEncoding.DecodeString(event.Data)

		if err != nil {
			t.Fatal(err)
		}

		transcript.Write(data)

		if event.Type == "result" {
			outcome = event.Outcome
		}
	}

	if err := scanner.Err(); err != nil {
		t.Fatal(err)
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

	if outcome != expectedOutcome || !strings.Contains(transcript.String(), want) {
		t.Fatalf("outcome %q, output %q", outcome, transcript.String())
	}
}

func TestJavaScriptSession(t *testing.T) {
	javascriptSession(t, "import { basename } from 'node:path';\nawait Promise.resolve();\nconsole.log(basename('/work/main.mjs'), JSON.stringify(process.argv.slice(2)));\n", `main.mjs ["Ada Lovelace","","你好"]`, "SUCCESS")
}

func TestJavaScriptAsyncBuiltins(t *testing.T) {
	javascriptSession(t, "import { writeFile, readFile } from 'node:fs/promises';\nimport { pbkdf2 } from 'node:crypto';\nimport { promisify } from 'node:util';\nawait writeFile('example.txt', 'saved');\nawait promisify(pbkdf2)('password','salt',1000,16,'sha256');\nconsole.log(await readFile('example.txt','utf8'));\n", "saved", "SUCCESS")
}

func TestJavaScriptWorkerThread(t *testing.T) {
	javascriptSession(t, "import { Worker } from 'node:worker_threads';\nconst worker = new Worker(\"const {parentPort}=require('node:worker_threads');parentPort.postMessage('worker ok')\",{eval:true});\nconsole.log(await new Promise((resolve,reject)=>{worker.once('message',resolve);worker.once('error',reject)}));\n", "worker ok", "SUCCESS")
}

func TestJavaScriptLimitsAndIsolation(t *testing.T) {
	for _, tc := range []struct{ name, source, want, outcome string }{
		{"syntax", "const = 1;", "SyntaxError", "RUNTIME_ERROR"},
		{"exception", "throw new Error('example failure');", "example failure", "RUNTIME_ERROR"},
		{"cpu", "while(true){}", "", "TIMEOUT"},
		{"output", "while(true)process.stdout.write('x'.repeat(4096));", "", "OUTPUT_LIMIT"},
		{"memory", "const buffers=[];while(true)buffers.push(Buffer.alloc(16*1024*1024,1));", "", "RESOURCE_LIMIT"},
		{"child process", "import {spawnSync} from 'node:child_process';const result=spawnSync(process.execPath,['--no-global-search-paths','-e','console.log(123)'],{encoding:'utf8'});if(result.status!==0)throw new Error(result.stderr);console.log(result.stdout);", "123", "SUCCESS"},
		{"host files", "import {existsSync} from 'node:fs';if(existsSync('/etc/passwd')||existsSync('/proc/self/status'))throw new Error('host files visible');console.log('host files denied');", "host files denied", "SUCCESS"},
		{"network", "try{await fetch('http://1.1.1.1',{signal:AbortSignal.timeout(500)});}catch{console.log('network denied');}", "network denied", "SUCCESS"},
		{"scratch", "import{writeFileSync}from'node:fs';try{for(let i=0;i<100;i++)writeFileSync(String(i),'x'.repeat(1048576));}catch(e){if(e.code!=='ENOSPC')throw e;console.log('scratch bounded');}", "scratch bounded", "SUCCESS"},
	} {
		t.Run(tc.name, func(t *testing.T) { javascriptSession(t, tc.source, tc.want, tc.outcome) })
	}
}

func TestJavaScriptProcessLimit(t *testing.T) {
	javascriptSession(t, "import{spawn}from'node:child_process';const children=[];let failures=0;for(let i=0;i<64;i++){const child=spawn('/bin/sleep',['30']);children.push(child);child.on('error',()=>{if(++failures===1){console.log('processes bounded');for(const c of children)c.kill();}});}", "processes bounded", "SUCCESS")
}

func TestJavaScriptSessionControls(t *testing.T) {
	if os.Getenv("SANDBOX_INTEGRATION") != "1" {
		t.Skip("requires provisioned Linux")
	}

	for _, tc := range []struct{ name, source, input, outcome string }{
		{"stop", "console.log('READY');setInterval(()=>{},1000);\n", "", "CANCELLED"},
		{"disconnect", "console.log('READY');setInterval(()=>{},1000);\n", "", "CANCELLED"},
		{"interrupt", "console.log('READY');setInterval(()=>{},1000);\n", "\x03", "RUNTIME_ERROR"},
		{"interrupt handler", "process.on('SIGINT',()=>{console.log('HANDLED');process.exit(0)});console.log('READY');setInterval(()=>{},1000);\n", "\x03ok\n", "SUCCESS"},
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
			encoder.Encode(map[string]string{"language": "javascript", "source": tc.source})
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
