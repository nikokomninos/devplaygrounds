//go:build linux

// Private live PTY transport. Django authenticates the browser before relaying here.
package main

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"net/http"
	"time"

	"github.com/coder/websocket"
	"github.com/coder/websocket/wsjson"
)

// The caller has checked private credentials and owner/editor identity.
// Either peer failing closes supervisor input and terminates the execution.
func serveTerminal(w http.ResponseWriter, r *http.Request, session *workerSession) {
	if r.Method != "GET" {
		w.WriteHeader(http.StatusMethodNotAllowed)

		return
	}

	session.mu.Lock()

	// A connection cannot take over an already attached editor, even after disconnect.
	if session.attached {
		session.mu.Unlock()
		http.Error(w, "Terminal already attached", http.StatusConflict)

		return
	}

	conn, err := websocket.Accept(w, r, nil)

	if err != nil {
		session.mu.Unlock()

		return
	}

	ctx, cancel := context.WithTimeout(r.Context(), 150*time.Second)
	defer cancel()
	defer conn.CloseNow()
	session.attached = true
	session.flush()
	session.live = make(chan json.RawMessage, 32)
	session.liveAbort = cancel
	events := append([]json.RawMessage{}, session.events...)
	done := session.done
	session.mu.Unlock()
	defer func() {
		_ = session.send(map[string]string{"type": "stop"})
		session.input.Close()
	}()
	conn.SetReadLimit(16384)

	go func() {
		defer cancel()

		for {
			var command sessionRequest

			if wsjson.Read(ctx, conn, &command) != nil {
				return
			}

			switch command.Type {
			case "input":
				data, err := base64.StdEncoding.DecodeString(command.Data)
				if err != nil || len(data) > 4096 {
					return
				}
			case "resize":
				if command.Rows < 1 || command.Rows > 200 || command.Cols < 1 || command.Cols > 500 {
					return
				}
			case "stop":
			default:
				return
			}

			if session.send(command) != nil {
				return
			}
		}
	}()

	write := func(value any) error {
		deadline, release := context.WithTimeout(ctx, time.Second)
		defer release()

		return wsjson.Write(deadline, conn, value)
	}

	// Capture replay and subscribe under the same lock: bytes cannot fall between them.
	if write(map[string]any{"type": "snapshot", "events": events, "done": done}) != nil || done {
		return
	}

	for {
		select {
		case <-ctx.Done():
			return
		case event, ok := <-session.live:
			if !ok || write(map[string]any{"type": "event", "event": event}) != nil {
				return
			}
		}
	}
}
