//go:build linux

// Claims one durable Django job at a time and bridges its leased controls/results.
package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"
)

type claimedJob struct {
	Language  string   `json:"language"`
	ID        string   `json:"id"`
	Lease     string   `json:"lease"`
	Owner     string   `json:"owner"`
	Editor    string   `json:"editor"`
	Source    string   `json:"source"`
	Arguments []string `json:"arguments"`
	Rows      uint16   `json:"rows"`
	Cols      uint16   `json:"cols"`
}

type workerAPI struct {
	base, key string
	client    *http.Client
}

// Credentials never follow redirects, and unavailable peers cannot block supervision.
func newWorkerAPI(base, key string) workerAPI {
	return workerAPI{strings.TrimRight(base, "/"), key, &http.Client{
		Timeout:       2 * time.Second,
		CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
	}}
}

func (api workerAPI) call(method, path string, value any, result any, identity *claimedJob) (int, error) {
	body, err := json.Marshal(value)

	if err != nil {
		return 0, err
	}

	request, err := http.NewRequest(method, api.base+path, bytes.NewReader(body))

	if err != nil {
		return 0, err
	}

	request.Header.Set("Authorization", "Bearer "+api.key)
	request.Header.Set("Content-Type", "application/json")

	if identity != nil {
		request.Header.Set("X-Execution-Owner", identity.Owner)
		request.Header.Set("X-Execution-Session", identity.Editor)
	}

	response, err := api.client.Do(request)

	if err != nil {
		return 0, err
	}

	defer response.Body.Close()

	if response.StatusCode < 200 || response.StatusCode >= 300 {
		return response.StatusCode, fmt.Errorf("execution API status %d", response.StatusCode)
	}

	if response.StatusCode != http.StatusNoContent && result != nil {
		err = json.NewDecoder(io.LimitReader(response.Body, 512*1024)).Decode(result)
	}

	return response.StatusCode, err
}

func claimJobs(base, key string) {
	api := newWorkerAPI(base, key)
	local := newWorkerAPI("http://127.0.0.1:8801", key)
	ticker := time.NewTicker(500 * time.Millisecond)
	defer ticker.Stop()

	for range ticker.C {
		var job claimedJob
		status, err := api.call("POST", "/internal/worker/jobs/claim", struct{}{}, &job, nil)

		if err == nil && status == http.StatusOK {
			runClaim(api, local, job)
		}
	}
}

// The local session owns containment; this bridge owns only bounded message delivery.
// A failed lease/control/report call stops local work, never retries the program.
func runClaim(api, local workerAPI, job claimedJob) {
	path := "/internal/worker/jobs/" + job.ID
	var accepted struct {
		ID string `json:"id"`
	}
	_, err := local.call("POST", "/sessions", job, &accepted, &job)

	if err != nil {
		api.call("POST", path+"/report", map[string]any{"lease": job.Lease, "done": true}, nil, nil)

		return
	}

	sessionPath := "/sessions/" + accepted.ID
	defer local.call("POST", sessionPath, map[string]string{"type": "stop"}, nil, &job)
	offset, ack := 0, 0
	ticker := time.NewTicker(100 * time.Millisecond)
	defer ticker.Stop()
	deadline := time.NewTimer(150 * time.Second)
	defer deadline.Stop()

	for {
		select {
		case <-deadline.C:
			return
		case <-ticker.C:
		}

		var controls struct {
			Stop     bool `json:"stop"`
			Commands []struct {
				Type     string `json:"type"`
				Data     string `json:"data,omitempty"`
				Rows     uint16 `json:"rows,omitempty"`
				Cols     uint16 `json:"cols,omitempty"`
				Sequence int    `json:"sequence"`
			} `json:"commands"`
		}
		_, err := api.call("POST", path+"/control", map[string]string{"lease": job.Lease}, &controls, nil)

		if err != nil {
			return
		}

		if controls.Stop {
			local.call("POST", sessionPath, map[string]string{"type": "stop"}, nil, &job)
		}

		for _, command := range controls.Commands {
			// An acknowledged-but-lost response cannot deliver a keystroke twice.
			if command.Sequence <= ack || controls.Stop {
				continue
			}

			if _, err := local.call("POST", sessionPath, command, nil, &job); err != nil {
				return
			}

			ack = command.Sequence
		}

		var snapshot struct {
			Events []json.RawMessage `json:"events"`
			Done   bool              `json:"done"`
		}
		_, err = local.call("GET", sessionPath, nil, &snapshot, &job)

		if err != nil || offset > len(snapshot.Events) {
			return
		}

		if snapshot.Events == nil {
			snapshot.Events = []json.RawMessage{}
		}

		_, err = api.call("POST", path+"/report", map[string]any{
			"lease": job.Lease, "offset": offset, "events": snapshot.Events[offset:], "ack": ack, "done": snapshot.Done,
		}, nil, nil)

		if err != nil {
			return
		}

		offset = len(snapshot.Events)

		if snapshot.Done {
			return
		}
	}
}
