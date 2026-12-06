//go:build linux

// Private loopback transport; Django supplies verified account/editor identity.
package main

import (
	"bufio"
	"crypto/rand"
	"crypto/subtle"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"os/exec"
	"strings"
	"sync"
	"time"
)

type workerSession struct {
	mu                sync.Mutex
	inputMu           sync.Mutex
	id, owner, editor string
	input             *os.File
	events            []json.RawMessage
	done              bool
	lastSeen          time.Time
	pendingType       string
	pending           []byte
	overflow          bool
	jobID             string
	attached          bool
	live              chan json.RawMessage
	liveAbort         func()
}

func serveWorker() int {
	key, err := os.ReadFile(os.Getenv("EXECUTION_WORKER_KEY_FILE"))

	if err != nil || len(strings.TrimSpace(string(key))) < 32 || os.Geteuid() != 0 {
		return 1
	}

	server := &http.Server{
		Addr: "127.0.0.1:8801", Handler: sessionHandler(strings.TrimSpace(string(key))),
		ReadHeaderTimeout: 2 * time.Second, ReadTimeout: 3 * time.Second, WriteTimeout: 3 * time.Second,
		IdleTimeout: 10 * time.Second, MaxHeaderBytes: 8192,
	}

	if api := os.Getenv("EXECUTION_API_URL"); api != "" {
		go claimJobs(api, strings.TrimSpace(string(key)))
	}

	returnCode := server.ListenAndServe()
	fmt.Fprintln(os.Stderr, returnCode)

	return 1
}

// This singleton owns the local execution slot; durable jobs belong to Django.
func sessionHandler(key string) http.Handler {
	var registry sync.Mutex
	var current *workerSession

	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		w.Header().Set("Content-Type", "application/json")

		if subtle.ConstantTimeCompare([]byte(r.Header.Get("Authorization")), []byte("Bearer "+key)) != 1 {
			http.Error(w, "Unauthorized", http.StatusUnauthorized)

			return
		}

		owner, editor := r.Header.Get("X-Execution-Owner"), r.Header.Get("X-Execution-Session")

		if owner == "" || editor == "" || len(owner) > 128 || len(editor) > 128 {
			http.Error(w, "Account and editor session required", http.StatusBadRequest)

			return
		}

		if r.URL.Path == "/sessions" && r.Method == "POST" {
			var start struct {
				Language  string   `json:"language"`
				JobID     string   `json:"id"`
				Source    string   `json:"source"`
				Arguments []string `json:"arguments"`
				Rows      uint16   `json:"rows"`
				Cols      uint16   `json:"cols"`
			}

			if json.NewDecoder(http.MaxBytesReader(w, r.Body, 512*1024)).Decode(&start) != nil || (start.Language != "" && start.Language != "cpp" && start.Language != "python" && start.Language != "javascript") || len(start.Source) > 65536 || len(start.Arguments) > 64 {
				http.Error(w, "Invalid source or arguments", http.StatusBadRequest)

				return
			}

			registry.Lock()
			defer registry.Unlock()

			if current != nil {
				current.mu.Lock()
				busy := !current.done
				current.mu.Unlock()

				if busy {
					http.Error(w, "Execution capacity busy", http.StatusServiceUnavailable)

					return
				}
			}

			var nonce [12]byte

			if _, err := rand.Read(nonce[:]); err != nil {
				http.Error(w, "Unavailable", 503)

				return
			}

			cmd := exec.Command("/usr/local/bin/playground-compile", "--session")
			in, err := cmd.StdinPipe()

			if err != nil {
				http.Error(w, "Unavailable", 503)

				return
			}

			out, err := cmd.StdoutPipe()

			if err != nil {
				in.Close()
				http.Error(w, "Unavailable", 503)

				return
			}

			if err := cmd.Start(); err != nil {
				in.Close()
				out.Close()
				http.Error(w, "Unavailable", 503)

				return
			}

			session := &workerSession{id: hex.EncodeToString(nonce[:]), jobID: start.JobID, owner: owner, editor: editor, input: in.(*os.File), lastSeen: time.Now()}
			current = session

			if err := session.send(start); err != nil {
				in.Close()
				_ = cmd.Wait()
				session.mu.Lock()
				session.done = true
				session.mu.Unlock()
				http.Error(w, "Unavailable", 503)

				return
			}

			go func() {
				lines := bufio.NewScanner(out)

				for lines.Scan() {
					session.mu.Lock()
					session.record(lines.Bytes())
					if session.live != nil {
						select {
						case session.live <- append(json.RawMessage(nil), lines.Bytes()...):
						default:
							session.overflow = true
							session.liveAbort()
							in.Close()
						}
					}
					session.mu.Unlock()
				}

				_ = cmd.Wait()
				in.Close()
				session.mu.Lock()
				session.flush()
				session.done = true
				if session.live != nil {
					close(session.live)
				}
				session.mu.Unlock()
			}()

			go func() {
				ticker := time.NewTicker(500 * time.Millisecond)
				defer ticker.Stop()

				for range ticker.C {
					session.mu.Lock()
					done, expired := session.done, time.Since(session.lastSeen) > 10*time.Second
					session.mu.Unlock()

					if done {
						return
					}

					if expired {
						_ = session.send(map[string]string{"type": "stop"})
						in.Close()

						return
					}
				}
			}()

			w.WriteHeader(http.StatusAccepted)
			json.NewEncoder(w).Encode(map[string]string{"id": session.id})

			return
		}

		registry.Lock()
		session := current
		registry.Unlock()

		if session != nil && session.jobID != "" && r.URL.Path == "/sessions/"+session.jobID+"/terminal" && session.owner == owner && session.editor == editor {
			serveTerminal(w, r, session)

			return
		}

		if session == nil || r.URL.Path != "/sessions/"+session.id || session.owner != owner || session.editor != editor {
			http.Error(w, "Not found", 404)

			return
		}

		if r.Method == "GET" {
			session.mu.Lock()
			defer session.mu.Unlock()
			session.lastSeen = time.Now()
			session.flush()
			json.NewEncoder(w).Encode(map[string]any{"events": session.events, "done": session.done})

			return
		}

		if r.Method == "POST" {
			var control sessionRequest

			if json.NewDecoder(http.MaxBytesReader(w, r.Body, 16384)).Decode(&control) != nil || (control.Type != "input" && control.Type != "resize" && control.Type != "stop") {
				http.Error(w, "Invalid control", 400)

				return
			}

			if session.send(control) != nil {
				http.Error(w, "Session closed", 409)

				return
			}

			w.WriteHeader(http.StatusNoContent)

			return
		}

		w.WriteHeader(http.StatusMethodNotAllowed)
	})
}

// Called under mu. Only unpublished adjacent bytes are merged; published event
// indices never change, so Django and browser replay cursors remain stable.
func (session *workerSession) record(raw []byte) {
	var event struct{ Type, Data string }

	if json.Unmarshal(raw, &event) != nil {
		session.input.Close()

		return
	}

	if event.Type == "result" {
		session.flush()

		if session.overflow {
			raw = []byte(`{"type":"result","outcome":"OUTPUT_LIMIT"}`)
		}

		// Reserve the terminal result until the supervisor confirms cleanup.
		session.events = append(session.events, append(json.RawMessage(nil), raw...))

		return
	}

	if session.overflow {
		return
	}

	if event.Type == "output" || event.Type == "diagnostics" {
		if session.pendingType != event.Type {
			session.flush()
		}

		data, err := base64.StdEncoding.DecodeString(event.Data)

		if err != nil {
			session.input.Close()

			return
		}

		session.pendingType = event.Type
		session.pending = append(session.pending, data...)

		if len(session.pending) >= 4096 {
			session.flush()
		}

		return
	}

	session.flush()
	session.appendBounded(raw)
}

func (session *workerSession) flush() {
	if len(session.pending) == 0 {
		return
	}

	raw, _ := json.Marshal(map[string]string{"type": session.pendingType, "data": base64.StdEncoding.EncodeToString(session.pending)})
	session.appendBounded(raw)
	session.pending = nil
}

func (session *workerSession) appendBounded(raw []byte) {
	if len(session.events) >= 4095 {
		session.overflow = true
		session.input.Close()

		return
	}

	session.events = append(session.events, append(json.RawMessage(nil), raw...))
}

func (session *workerSession) send(value any) error {
	session.inputMu.Lock()
	defer session.inputMu.Unlock()

	if err := session.input.SetWriteDeadline(time.Now().Add(100 * time.Millisecond)); err != nil {
		return err
	}

	return json.NewEncoder(session.input).Encode(value)
}
