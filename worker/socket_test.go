//go:build linux

package main

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/coder/websocket"
	"github.com/coder/websocket/wsjson"
)

// Exercise real PTY input/output without waiting for the durable job polling loop.
func TestLiveTerminalRoundTripAndDisconnect(t *testing.T) {
	if os.Getenv("SANDBOX_INTEGRATION") != "1" {
		t.Skip("requires provisioned Linux")
	}

	key := strings.Repeat("test-key", 8)
	server := httptest.NewServer(sessionHandler(key))
	defer server.Close()
	api := newWorkerAPI(server.URL, key)
	identity := claimedJob{ID: "socket-job", Owner: "owner", Editor: "editor"}
	var accepted struct {
		ID string `json:"id"`
	}
	_, err := api.call("POST", "/sessions", map[string]any{
		"id":     identity.ID,
		"source": "#include <unistd.h>\n#include <termios.h>\nint main(){termios t;tcgetattr(0,&t);t.c_lflag &= ~(ICANON|ECHO);tcsetattr(0,TCSANOW,&t);write(1,\"READY\",5);char c;while(read(0,&c,1)==1)write(1,&c,1);}",
	}, &accepted, &identity)

	if err != nil {
		t.Fatal(err)
	}

	ctx, cancel := context.WithTimeout(context.Background(), 8*time.Second)
	defer cancel()
	headers := http.Header{"Authorization": {"Bearer " + key}, "X-Execution-Owner": {identity.Owner}, "X-Execution-Session": {identity.Editor}}
	url := strings.Replace(server.URL, "http://", "ws://", 1) + "/sessions/socket-job/terminal"
	conn, _, err := websocket.Dial(ctx, url, &websocket.DialOptions{HTTPHeader: headers})

	if err != nil {
		t.Fatal(err)
	}

	defer conn.CloseNow()
	var transcript strings.Builder
	readOutput := func(until string) {
		for !strings.Contains(transcript.String(), until) {
			var frame struct {
				Type   string
				Events []json.RawMessage
				Event  json.RawMessage
			}

			if err := wsjson.Read(ctx, conn, &frame); err != nil {
				t.Fatal(err)
			}

			if frame.Event != nil {
				frame.Events = append(frame.Events, frame.Event)
			}

			for _, raw := range frame.Events {
				var event struct{ Type, Data string }
				json.Unmarshal(raw, &event)

				if event.Type == "output" {
					data, _ := base64.StdEncoding.DecodeString(event.Data)
					transcript.Write(data)
				}
			}
		}
	}

	readOutput("READY")
	other, response, err := websocket.Dial(ctx, url, &websocket.DialOptions{HTTPHeader: headers})

	if err == nil {
		other.CloseNow()
		t.Fatal("second connection took over the terminal")
	}

	if response == nil || response.StatusCode != 409 {
		t.Fatal("takeover was not rejected")
	}

	start := time.Now()
	err = wsjson.Write(ctx, conn, map[string]string{"type": "input", "data": base64.StdEncoding.EncodeToString([]byte("z"))})

	if err != nil {
		t.Fatal(err)
	}

	readOutput("READYz")
	t.Logf("live input-to-output latency: %s", time.Since(start))
	err = wsjson.Write(ctx, conn, map[string]any{"type": "resize", "rows": 40, "cols": 100})

	if err != nil {
		t.Fatal(err)
	}

	var resized struct {
		Event struct {
			Type       string
			Rows, Cols int
		}
	}

	if err := wsjson.Read(ctx, conn, &resized); err != nil {
		t.Fatal(err)
	}

	if resized.Event.Type != "resize" || resized.Event.Rows != 40 || resized.Event.Cols != 100 {
		t.Fatalf("resize not delivered: %+v", resized)
	}

	conn.CloseNow()

	for until := time.Now().Add(3 * time.Second); time.Now().Before(until); {
		var snapshot struct{ Done bool }
		_, err := api.call("GET", "/sessions/"+accepted.ID, nil, &snapshot, &identity)

		if err == nil && snapshot.Done {
			return
		}

		time.Sleep(20 * time.Millisecond)
	}

	t.Fatal("disconnect did not terminate the session")
}
