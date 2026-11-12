package main_test

import (
	"bufio"
	"encoding/base64"
	"encoding/json"
	"os"
	"os/exec"
	"strings"
	"testing"
)

// Exercise the installed session command through its JSON-lines interface.
func TestInteractiveSession(t *testing.T) {
	if os.Getenv("SANDBOX_INTEGRATION") != "1" {
		t.Skip("requires the provisioned Linux VM")
	}

	cmd := exec.Command("/usr/local/bin/playground-compile", "--session")
	in, _ := cmd.StdinPipe()
	out, _ := cmd.StdoutPipe()
	cmd.Stderr = os.Stderr

	if err := cmd.Start(); err != nil {
		t.Fatal(err)
	}

	defer cmd.Process.Kill()
	encoder := json.NewEncoder(in)
	encoder.Encode(map[string]any{"source": "#include <iostream>\n#include <string>\nint main(int argc,char**argv){std::string s; std::cout<<\"Name? \"<<std::flush; std::getline(std::cin,s); std::cout<<argv[1]<<\":\"<<s<<std::endl;}", "arguments": []string{"Ada Lovelace"}})
	var transcript strings.Builder
	scanner := bufio.NewScanner(out)

	for scanner.Scan() {
		var event struct{ Type, Data, Outcome string }

		if err := json.Unmarshal(scanner.Bytes(), &event); err != nil {
			t.Fatal(err)
		}

		if event.Type == "running" {
			encoder.Encode(map[string]any{"type": "input", "data": base64.StdEncoding.EncodeToString([]byte("Grace\n"))})
		}

		if event.Type == "output" {
			data, _ := base64.StdEncoding.DecodeString(event.Data)
			transcript.Write(data)
		}

		if event.Type == "result" {
			if event.Outcome != "SUCCESS" || !strings.Contains(transcript.String(), "Ada Lovelace:Grace") {
				t.Fatalf("outcome %s, transcript %q", event.Outcome, transcript.String())
			}
		}
	}

	if err := cmd.Wait(); err != nil {
		t.Fatal(err)
	}

	if !strings.Contains(transcript.String(), "Ada Lovelace:Grace") {
		t.Fatal("no interactive result", transcript.String())
	}
}
