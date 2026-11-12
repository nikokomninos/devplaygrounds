//go:build linux

package main

import (
	"encoding/base64"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"
)

func TestPrivateTransportRejectsMissingCredentialAndIdentity(t *testing.T) {
	key := strings.Repeat("test-key", 8)
	server := httptest.NewServer(sessionHandler(key))
	defer server.Close()

	for _, validKey := range []bool{false, true} {
		request, _ := http.NewRequest("POST", server.URL+"/sessions", strings.NewReader(`{"source":"int main(){}"}`))

		if validKey {
			request.Header.Set("Authorization", "Bearer "+key)
		}

		response, err := http.DefaultClient.Do(request)

		if err != nil {
			t.Fatal(err)
		}

		response.Body.Close()
		want := http.StatusUnauthorized
		if validKey {
			want = http.StatusBadRequest
		}

		if response.StatusCode != want {
			t.Fatalf("got %d want %d", response.StatusCode, want)
		}
	}
}

func TestPrivateTransportBindsAccountAndEditor(t *testing.T) {
	if os.Getenv("SANDBOX_INTEGRATION") != "1" {
		t.Skip("requires Linux session command")
	}

	key := strings.Repeat("test-key", 8)
	server := httptest.NewServer(sessionHandler(key))
	defer server.Close()
	call := func(method, path, owner, editor, body string) *http.Response {
		request, _ := http.NewRequest(method, server.URL+path, strings.NewReader(body))
		request.Header.Set("Authorization", "Bearer "+key)
		request.Header.Set("X-Execution-Owner", owner)
		request.Header.Set("X-Execution-Session", editor)
		response, err := http.DefaultClient.Do(request)

		if err != nil {
			t.Fatal(err)
		}

		return response
	}

	accepted := call("POST", "/sessions", "alice", "tab-a", `{"source":"#include <unistd.h>\nint main(){for(;;)pause();}"}`)
	var session struct {
		ID string `json:"id"`
	}
	json.NewDecoder(accepted.Body).Decode(&session)
	accepted.Body.Close()

	if accepted.StatusCode != 202 || session.ID == "" {
		t.Fatalf("submission failed: %d", accepted.StatusCode)
	}

	path := "/sessions/" + session.ID

	for _, identity := range [][2]string{{"bob", "tab-a"}, {"alice", "tab-b"}} {
		response := call("GET", path, identity[0], identity[1], "")
		response.Body.Close()

		if response.StatusCode != 404 {
			t.Fatalf("unauthorized session access: %d", response.StatusCode)
		}
	}

	response := call("POST", path, "alice", "tab-a", `{"type":"stop"}`)
	response.Body.Close()

	if response.StatusCode != 204 {
		t.Fatalf("stop rejected: %d", response.StatusCode)
	}

	for until := time.Now().Add(3 * time.Second); time.Now().Before(until); {
		response := call("GET", path, "alice", "tab-a", "")
		var state struct {
			Done bool `json:"done"`
		}
		json.NewDecoder(response.Body).Decode(&state)
		response.Body.Close()

		if state.Done {
			return
		}

		time.Sleep(20 * time.Millisecond)
	}

	t.Fatal("session did not confirm termination")
}

func TestTinyWritesRetainSuccessfulOutcome(t *testing.T) {
	if os.Getenv("SANDBOX_INTEGRATION") != "1" {
		t.Skip("requires Linux session command")
	}

	key := strings.Repeat("test-key", 8)
	server := httptest.NewServer(sessionHandler(key))
	defer server.Close()
	api := newWorkerAPI(server.URL, key)
	identity := claimedJob{Owner: "owner", Editor: "editor"}
	var accepted struct {
		ID string `json:"id"`
	}
	_, err := api.call("POST", "/sessions", map[string]any{"source": "#include <unistd.h>\nint main(){for(int i=0;i<1150;i++){write(1,\"x\",1);usleep(2000);}}"}, &accepted, &identity)

	if err != nil {
		t.Fatal(err)
	}

	for until := time.Now().Add(8 * time.Second); time.Now().Before(until); {
		var snapshot struct {
			Events []struct{ Type, Data, Outcome string }
			Done   bool
		}
		_, err := api.call("GET", "/sessions/"+accepted.ID, nil, &snapshot, &identity)

		if err != nil {
			t.Fatal(err)
		}

		if snapshot.Done {
			var output strings.Builder
			outcome := ""

			for _, event := range snapshot.Events {
				if event.Type == "output" {
					data, _ := base64.StdEncoding.DecodeString(event.Data)
					output.Write(data)
				}

				if event.Type == "result" {
					outcome = event.Outcome
				}
			}

			if outcome != "SUCCESS" || output.Len() != 1150 {
				t.Fatalf("outcome=%s bytes=%d", outcome, output.Len())
			}

			return
		}

		time.Sleep(100 * time.Millisecond)
	}

	t.Fatal("tiny-write session did not finish")
}
