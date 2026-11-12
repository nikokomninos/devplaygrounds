//go:build linux

package main

import (
	"encoding/base64"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"sync"
	"testing"
)

// Real sandbox/PTY execution through the private claim/control/report contract.
func TestDurableWorkerInteractiveContract(t *testing.T) {
	if os.Getenv("SANDBOX_INTEGRATION") != "1" {
		t.Skip("requires Linux session command")
	}

	key := strings.Repeat("test-key", 8)
	local := httptest.NewServer(sessionHandler(key))
	defer local.Close()
	running, completed, acknowledged := false, false, false
	var mutex sync.Mutex
	var transcript strings.Builder
	api := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		mutex.Lock()
		defer mutex.Unlock()

		if r.Header.Get("Authorization") != "Bearer "+key {
			t.Error("worker credential missing")
			w.WriteHeader(403)

			return
		}

		if strings.HasSuffix(r.URL.Path, "/control") {
			commands := []map[string]any{}

			if running && !acknowledged {
				commands = append(commands, map[string]any{"type": "input", "data": base64.StdEncoding.EncodeToString([]byte("Grace\n")), "sequence": 1})
			}

			json.NewEncoder(w).Encode(map[string]any{"stop": false, "commands": commands})

			return
		}

		var report struct {
			Lease  string                                 `json:"lease"`
			Ack    int                                    `json:"ack"`
			Done   bool                                   `json:"done"`
			Events []struct{ Type, Data, Outcome string } `json:"events"`
		}

		if json.NewDecoder(r.Body).Decode(&report) != nil || report.Lease != "test-lease" {
			t.Error("invalid leased report")
			w.WriteHeader(400)

			return
		}

		for _, event := range report.Events {
			switch event.Type {
			case "running":
				running = true
			case "output":
				data, _ := base64.StdEncoding.DecodeString(event.Data)
				transcript.Write(data)
			case "result":
				completed = event.Outcome == "SUCCESS"
			}
		}

		acknowledged = acknowledged || report.Ack == 1
		w.WriteHeader(204)
	}))
	defer api.Close()

	runClaim(newWorkerAPI(api.URL, key), newWorkerAPI(local.URL, key), claimedJob{
		ID: "test-job", Lease: "test-lease", Owner: "owner", Editor: "editor", Rows: 24, Cols: 80,
		Source: "#include <iostream>\n#include <string>\nint main(int n,char**v){std::string s; std::getline(std::cin,s); std::cout<<v[1]<<\":\"<<s<<std::endl;}", Arguments: []string{"Ada Lovelace"},
	})
	mutex.Lock()
	defer mutex.Unlock()

	if !completed || !acknowledged || !strings.Contains(transcript.String(), "Ada Lovelace:Grace") {
		t.Fatalf("completed=%v ack=%v transcript=%q", completed, acknowledged, transcript.String())
	}
}
