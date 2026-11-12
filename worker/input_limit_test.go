//go:build linux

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

// The supervisor enforces the combined budget regardless of the input transport.
func TestSessionTotalInputBudget(t *testing.T) {
	if os.Getenv("SANDBOX_INTEGRATION") != "1" {
		t.Skip("requires provisioned Linux")
	}

	cmd := exec.Command("/usr/local/bin/playground-compile", "--session")
	in, _ := cmd.StdinPipe()
	out, _ := cmd.StdoutPipe()

	if err := cmd.Start(); err != nil {
		t.Fatal(err)
	}

	defer cmd.Process.Kill()
	encoder := json.NewEncoder(in)
	encoder.Encode(map[string]string{"source": `#include <unistd.h>
#include <termios.h>
int main(){termios t;tcgetattr(0,&t);cfmakeraw(&t);tcsetattr(0,TCSANOW,&t);write(1,"READY",5);char b[4096];for(;;){int n=0;while(n<4096){int r=read(0,b+n,4096-n);if(r<=0)return 1;n+=r;}write(1,"ACK",3);}}`})
	chunks, acknowledged := 0, 0
	transcript, outcome := "", ""
	lines := bufio.NewScanner(out)

	for lines.Scan() {
		var event struct{ Type, Data, Outcome string }
		json.Unmarshal(lines.Bytes(), &event)

		if event.Type == "output" {
			data, _ := base64.StdEncoding.DecodeString(event.Data)
			transcript += string(data)
		}

		acknowledged = strings.Count(transcript, "ACK")

		if strings.Contains(transcript, "READY") && chunks == acknowledged {
			if chunks < 16 {
				encoder.Encode(map[string]string{"type": "input", "data": base64.StdEncoding.EncodeToString([]byte(strings.Repeat("x", 4096)))})
				chunks++
			} else {
				encoder.Encode(map[string]string{"type": "input", "data": "eA=="})
				chunks++
			}
		}

		if event.Type == "result" {
			outcome = event.Outcome
		}
	}

	if err := cmd.Wait(); err != nil {
		t.Fatal(err)
	}

	if outcome != "INPUT_LIMIT" || acknowledged != 16 {
		t.Fatalf("outcome=%s acknowledged=%d", outcome, acknowledged)
	}
}
