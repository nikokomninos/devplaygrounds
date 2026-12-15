"use client";

/** Runs immutable editor snapshots and displays bounded compiler/terminal output. */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";
import type { Terminal } from "@xterm/xterm";
import { Button } from "@/components/ui/button";
import { parseArguments } from "@/lib/arguments";
import "@xterm/xterm/css/xterm.css";

interface ExecutionTerminalProps {
  argumentsControl: ReactNode;
  onArgumentsError?: (message: string) => void;
  accountId: string | null;
  source: string;
  language?: string;
  arguments: string;
  playgroundId?: string;
  disabled: boolean;
}

interface TerminalEvent {
  type: "output" | "diagnostics" | "resize" | "running" | "result";
  data?: string;
  rows?: number;
  cols?: number;
}

interface TerminalFrame {
  type: "snapshot" | "event";
  events?: TerminalEvent[];
  event?: TerminalEvent;
  done?: boolean;
}

interface ExecutionJob {
  id: string;
  state: string;
  phase: string;
  outcome: string;
  events: TerminalEvent[];
  done: boolean;
  cancel_requested: boolean;
  runtime_started_at: string | null;
  runtime_seconds: number;
}

const outcomes: Record<string, string> = {
  SUCCESS: "Finished successfully.",
  COMPILE_ERROR: "Compilation failed. Check the compiler diagnostics.",
  RUNTIME_ERROR: "The program exited with an error or signal.",
  TIMEOUT: "The execution time limit was reached.",
  RESOURCE_LIMIT: "The program exceeded a CPU, memory, or process limit.",
  OUTPUT_LIMIT: "Execution stopped after reaching the output limit.",
  INPUT_LIMIT: "Execution stopped because terminal input exceeded its limit.",
  CANCELLED: "Execution stopped.",
  QUEUE_TIMEOUT:
    "Execution capacity stayed busy for 30 seconds. Click Run to try again.",
  INFRASTRUCTURE_ERROR:
    "The execution worker was interrupted. Click Run to try again.",
};

export default function ExecutionTerminal(props: ExecutionTerminalProps) {
  const [opened, setOpened] = useState(false);
  const reduceMotion = useReducedMotion();
  const [busy, setBusy] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [job, setJob] = useState<ExecutionJob | null>(null);
  const [error, setError] = useState("");
  const [diagnostics, setDiagnostics] = useState("");
  const [snapshot, setSnapshot] = useState<{
    source: string;
    arguments: string;
  } | null>(null);
  const [now, setNow] = useState(0);
  const host = useRef<HTMLDivElement>(null);
  const terminal = useRef<Terminal | null>(null);
  const cleanupTerminal = useRef<(() => void) | null>(null);
  const identity = useRef("");
  const session = useRef<string | null>(null);
  const active = useRef(false);
  const pending = useRef(false);
  const stopRequested = useRef(false);
  const inputEnabled = useRef(false);
  const forbidden = useRef(props.disabled);
  const seen = useRef(0);
  const replaying = useRef(false);
  const socket = useRef<WebSocket | null>(null);
  const liveStarted = useRef(false);
  const connectionStarted = useRef(false);
  const renderQueue = useRef(Promise.resolve());
  const stream = useRef<AbortController | null>(null);
  const decoder = useRef(new TextDecoder());

  async function request(path: string, value?: object, keepalive = false) {
    const response = await fetch(`/api/executions${path}`, {
      method: value ? "POST" : "GET",
      cache: "no-store",
      keepalive,
      headers: {
        "Content-Type": "application/json",
        "X-Execution-Session": identity.current,
        ...(props.accountId ? { "X-Playground-Account": props.accountId } : {}),
      },
      ...(value ? { body: JSON.stringify(value) } : {}),
      signal:
        path.endsWith("/events") && stream.current
          ? AbortSignal.any([stream.current.signal, AbortSignal.timeout(8000)])
          : AbortSignal.timeout(5000),
    });

    if (!response.ok) {
      const problem = await response.json().catch(() => null);

      throw new Error(
        response.status === 401 || response.status === 403
          ? "Sign in to the original account in another tab. Your edits are still here."
          : (problem?.detail ??
              "Execution unavailable. Your edits are still here."),
        { cause: response.status },
      );
    }

    return response;
  }

  function stop() {
    const id = session.current;
    stopRequested.current = true;
    inputEnabled.current = false;
    setStopping(true);

    if (socket.current?.readyState === WebSocket.OPEN)
      socket.current.send(JSON.stringify({ type: "stop" }));

    if (id)
      void request(`/${id}`, { type: "stop" }).catch(() => {
        if (active.current && id === session.current) {
          setError(
            "Stop could not be delivered. Disconnect cleanup and the worker deadline still apply.",
          );
          // End healthy heartbeats and enter the bounded cleanup/status recovery path.
          stream.current?.abort();
        }
      });
  }

  function control(value: object) {
    const connection = socket.current;

    if (
      !inputEnabled.current ||
      forbidden.current ||
      connection?.readyState !== WebSocket.OPEN
    )
      return;

    if (connection.bufferedAmount > 16384) {
      setError("Terminal input is arriving too quickly. Stopping execution.");
      stop();

      return;
    }

    connection.send(JSON.stringify(value));
  }

  async function writeEvents(events: TerminalEvent[], id: string) {
    replaying.current = true;

    for (const event of events) {
      if (!active.current || id !== session.current || !terminal.current)
        return;

      if (
        (event.type === "output" || event.type === "diagnostics") &&
        event.data
      ) {
        const bytes = Uint8Array.from(atob(event.data), (char) =>
          char.charCodeAt(0),
        );

        if (event.type === "diagnostics") {
          const text = decoder.current.decode(bytes, { stream: true });
          setDiagnostics((previous) => previous + text);
        } else {
          const term = terminal.current;
          await new Promise<void>((resolve) => term.write(bytes, resolve));
        }
      } else if (event.type === "resize" && event.rows && event.cols) {
        terminal.current.resize(event.cols, event.rows);
      } else if (event.type === "running") {
        inputEnabled.current = !stopRequested.current;
      } else if (event.type === "result") {
        inputEnabled.current = false;
      }
    }

    replaying.current = false;
  }

  async function connectTerminal(id: string) {
    connectionStarted.current = true;
    const response = await request(`/${id}/terminal-ticket`, {});
    const { ticket }: { ticket: string } = await response.json();

    if (!active.current || id !== session.current) return;

    const url = new URL(`/ws/executions/${id}`, window.location.href);
    url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
    const connection = new WebSocket(url);
    socket.current = connection;

    await new Promise<void>((resolve, reject) => {
      let finished = false;
      let ready = false;
      let buffered = 0;
      const timeout = setTimeout(() => {
        connection.close();
        reject(new Error("The terminal connection timed out."));
      }, 8000);

      connection.onopen = () => connection.send(JSON.stringify({ ticket }));
      connection.onmessage = (message) => {
        if (!active.current || id !== session.current) return;

        if (
          typeof message.data !== "string" ||
          message.data.length > 512 * 1024 ||
          ++buffered > 64
        ) {
          connection.close();
          reject(new Error("Terminal transport exceeded its limit."));

          return;
        }

        let frame: TerminalFrame;

        try {
          frame = JSON.parse(message.data);

          if (frame.type !== "snapshot" && frame.type !== "event")
            throw new Error("Invalid terminal message.");

          // Receipt, rather than rendering, confirms normal completion before close fires.
          finished ||= Boolean(
            frame.done ||
            frame.event?.type === "result" ||
            frame.events?.some((event) => event.type === "result"),
          );
        } catch (failure) {
          reject(failure);
          connection.close();

          return;
        }

        renderQueue.current = renderQueue.current
          .then(async () => {
            if (!active.current || id !== session.current) return;

            if (frame.type === "snapshot" && frame.events) {
              liveStarted.current = true;
              await writeEvents(frame.events.slice(seen.current), id);
              seen.current = Math.max(seen.current, frame.events.length);
              ready = true;
              clearTimeout(timeout);
              // Fit changes during compilation could not reach the running PTY yet.
              if (terminal.current)
                control({
                  type: "resize",
                  rows: terminal.current.rows,
                  cols: terminal.current.cols,
                });
              resolve();
            } else if (frame.type === "event" && frame.event) {
              await writeEvents([frame.event], id);
            } else {
              throw new Error("Invalid terminal message.");
            }
          })
          .catch((failure) => {
            reject(failure);
            connection.close();
          })
          .finally(() => {
            buffered -= 1;
          });
      };
      connection.onerror = () => connection.close();
      connection.onclose = () => {
        clearTimeout(timeout);

        if (!ready && !finished)
          reject(new Error("The terminal connection could not be opened."));

        if (
          active.current &&
          id === session.current &&
          pending.current &&
          !finished
        ) {
          inputEnabled.current = false;
          setError("Terminal connection interrupted. Stopping execution.");
          stop();
          stream.current?.abort();
        }
      };
    });
  }

  async function show(next: ExecutionJob): Promise<boolean> {
    if (!active.current || next.id !== session.current || !terminal.current)
      return true;

    if (
      next.phase === "RUNNING" &&
      !next.done &&
      !next.cancel_requested &&
      !connectionStarted.current
    ) {
      try {
        await connectTerminal(next.id);
      } catch (failure) {
        if (!(failure instanceof Error) || failure.cause !== 409) throw failure;

        // A short run can finish after the running update but before attachment.
        const response = await request(`/${next.id}`);
        const current: ExecutionJob = await response.json();

        if (!current.done && !current.cancel_requested) throw failure;

        return show(current);
      }
    }

    if (!liveStarted.current) {
      await writeEvents(next.events.slice(seen.current), next.id);
      seen.current = Math.max(seen.current, next.events.length);
    }

    const started =
      next.phase === "RUNNING" &&
      !inputEnabled.current &&
      !stopRequested.current;
    inputEnabled.current =
      next.phase === "RUNNING" &&
      !next.done &&
      !next.cancel_requested &&
      !stopRequested.current;
    setJob(next);
    setNow(Date.now());

    if (started && !next.done)
      control({
        type: "resize",
        rows: terminal.current.rows,
        cols: terminal.current.cols,
      });

    if (next.done) {
      pending.current = false;
      setBusy(false);
      setStopping(false);
    }

    return next.done;
  }

  // Status streams reauthenticate regularly; live bytes bypass database polling.
  async function receive(id: string) {
    try {
      while (active.current && id === session.current) {
        stream.current = new AbortController();
        const response = await request(`/${id}/events`);
        const reader = response.body?.getReader();

        if (!reader)
          throw new Error("The terminal connection could not be opened.");

        const text = new TextDecoder();
        let buffer = "";
        let done = false;

        while (!done) {
          const chunk = await reader.read();
          if (chunk.done) break;
          buffer += text.decode(chunk.value, { stream: true });

          if (buffer.length > 512 * 1024)
            throw new Error("Terminal response exceeded its limit.");

          let end: number;

          while (!done && (end = buffer.indexOf("\n\n")) >= 0) {
            const line = buffer.slice(0, end);
            buffer = buffer.slice(end + 2);

            if (line.startsWith("data: ")) {
              const next: ExecutionJob = JSON.parse(line.slice(6));
              done = await show(next);
            }
          }
        }

        await reader.cancel();

        if (done) return;
      }
    } catch (failure) {
      if (!active.current || id !== session.current) return;

      inputEnabled.current = false;
      setError(
        failure instanceof Error
          ? failure.message
          : "Terminal connection interrupted.",
      );
      socket.current?.close();
      stop();

      // Confirm cleanup if the API recovers; never resubmit an interrupted program.
      const until = Date.now() + 12000;

      while (active.current && id === session.current && Date.now() < until) {
        await new Promise((resolve) => setTimeout(resolve, 500));

        try {
          await request(`/${id}`, { type: "stop" });
          const response = await request(`/${id}`);
          const next: ExecutionJob = await response.json();
          await show(next);

          if (next.done) return;
        } catch {
          // Stop polling after this window so the server's disconnect timer can expire.
        }
      }
    }
  }

  async function loadTerminal() {
    if (terminal.current) return terminal.current;

    const [{ Terminal }, { FitAddon }] = await Promise.all([
      import("@xterm/xterm"),
      import("@xterm/addon-fit"),
    ]);

    if (!active.current || !host.current)
      throw new Error("Editor session closed.");

    const theme = () => {
      const colors = getComputedStyle(document.documentElement);

      return {
        background: colors.getPropertyValue("--background").trim(),
        foreground: colors.getPropertyValue("--foreground").trim(),
      };
    };
    const term = new Terminal({
      cols: 80,
      rows: 12,
      fontSize: 13,
      scrollback: 1000,
      theme: theme(),
      linkHandler: { activate: () => {} },
      windowOptions: {},
    });
    const fit = new FitAddon();
    term.loadAddon(fit);
    term.open(host.current);
    terminal.current = term;
    // Submitted output cannot change the page title, clipboard, or open links.
    for (const code of [0, 2, 52])
      term.parser.registerOscHandler(code, () => true);

    term.onData((data) => {
      const bytes = new TextEncoder().encode(data);

      for (let i = 0; i < bytes.length; i += 4096)
        control({
          type: "input",
          data: btoa(String.fromCharCode(...bytes.slice(i, i + 4096))),
        });
    });
    term.onResize(({ rows, cols }) => {
      if (!replaying.current) control({ type: "resize", rows, cols });
    });
    const resize = new ResizeObserver(() => fit.fit());
    resize.observe(host.current);
    const observer = new MutationObserver(() => {
      term.options.theme = theme();
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme", "class"],
    });
    cleanupTerminal.current = () => {
      resize.disconnect();
      observer.disconnect();
      term.dispose();
    };
    fit.fit();

    return term;
  }

  useEffect(() => {
    active.current = true;
    identity.current = crypto.randomUUID();

    function departure() {
      if (session.current && pending.current)
        void request(`/${session.current}`, { type: "stop" }, true).catch(
          () => {},
        );
    }

    // pagehide runs after a confirmed departure; cancelled unload warnings keep input live.
    window.addEventListener("pagehide", departure);

    return () => {
      active.current = false;
      inputEnabled.current = false;
      departure();
      stream.current?.abort();
      socket.current?.close();
      cleanupTerminal.current?.();
      terminal.current = null;
      window.removeEventListener("pagehide", departure);
    };
    // Each editor mount owns one account-bound identity and terminal.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    forbidden.current = props.disabled;

    if (props.disabled && pending.current) stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.disabled]);

  useEffect(() => {
    if (!busy || !job?.runtime_started_at) return;

    const timer = setInterval(() => setNow(Date.now()), 250);

    return () => clearInterval(timer);
  }, [busy, job?.runtime_started_at]);

  async function start() {
    if (pending.current || props.disabled) return;

    const captured = { source: props.source, arguments: props.arguments };
    setError("");

    try {
      try {
        parseArguments(captured.arguments);
      } catch (failure) {
        props.onArgumentsError?.(
          failure instanceof Error ? failure.message : "Invalid arguments.",
        );
        return;
      }

      if (new TextEncoder().encode(captured.source).length > 65536)
        throw new Error("Source must use at most 65,536 UTF-8 bytes.");

      socket.current?.close();
      connectionStarted.current = false;
      liveStarted.current = false;
      pending.current = true;
      stopRequested.current = false;
      setBusy(true);
      setStopping(false);
      setOpened(true);
      const term = await loadTerminal();

      if (!props.accountId) {
        // Serialize first-visit cookies across tabs before admitting a run.
        await navigator.locks.request("execution-visitor", () =>
          request("/identity", {}),
        );
      }

      if (!active.current) return;

      const response = await request("", {
        ...captured,
        playground_id: props.playgroundId,
        language: props.language ?? "cpp",
        rows: term.rows,
        cols: term.cols,
      });
      const accepted: ExecutionJob = await response.json();

      if (!active.current) {
        void request(`/${accepted.id}`, { type: "stop" }, true).catch(() => {});

        return;
      }

      await renderQueue.current;
      session.current = accepted.id;
      seen.current = 0;
      decoder.current = new TextDecoder();
      term.reset();
      setDiagnostics("");
      setSnapshot(captured);
      setJob(accepted);

      if (stopRequested.current) stop();

      void receive(accepted.id);
    } catch (failure) {
      pending.current = false;
      setBusy(false);
      setStopping(false);

      if (active.current)
        setError(
          failure instanceof Error
            ? failure.message
            : "Run could not be submitted. Check status before trying again.",
        );
    }
  }

  const remaining = job?.runtime_started_at
    ? Math.max(
        0,
        Math.ceil(
          job.runtime_seconds -
            (now - Date.parse(job.runtime_started_at)) / 1000,
        ),
      )
    : null;
  const status = stopping
    ? "Stopping…"
    : job?.done
      ? (outcomes[job.outcome] ?? "Execution finished.")
      : job?.phase === "RUNNING"
        ? `Running · ${remaining}s remaining`
        : job?.state === "QUEUED"
          ? "Queued"
          : busy
            ? "Compiling…"
            : "Ready";

  return (
    <section aria-label="Execution" className="shrink-0 border-t border-border">
      <div className="flex items-center gap-2 px-3 py-2 text-xs">
        <Button
          variant="constructive"
          onClick={() => void start()}
          disabled={busy || props.disabled}
        >
          Run
        </Button>
        {busy && (
          <Button onClick={stop} disabled={stopping} variant="destructive">
            {stopping ? "Stopping…" : "Stop"}
          </Button>
        )}
        <span role="status" className="min-w-0 flex-1">
          {status}
        </span>
        {props.argumentsControl}
      </div>
      {error && (
        <p role="alert" className="px-3 pb-2 text-sm">
          {error}
        </p>
      )}
      {snapshot &&
        (snapshot.source !== props.source ||
          snapshot.arguments !== props.arguments) && (
          <p className="px-3 pb-2 text-xs">
            Code or arguments changed since this run.
          </p>
        )}
      {diagnostics && (
        <div className="border-t border-border px-3 py-2">
          <p className="text-xs">Compiler diagnostics</p>
          <pre
            aria-label="Compiler diagnostics"
            className="max-h-32 overflow-auto font-mono text-xs whitespace-pre-wrap"
          >
            {diagnostics}
          </pre>
        </div>
      )}
      <button
        type="button"
        aria-expanded={opened}
        aria-controls="execution-terminal-panel"
        onClick={() => setOpened(!opened)}
        className="flex min-h-8 w-full cursor-pointer items-center justify-between px-4 text-sm transition-opacity duration-150 hover:opacity-85 focus-visible:underline motion-reduce:transition-none"
      >
        <span>Terminal</span>
        <span aria-hidden="true">{opened ? "−" : "+"}</span>
      </button>
      {/* Keep xterm mounted so collapsing preserves output and the live session. */}
      <motion.div
        id="execution-terminal-panel"
        initial={false}
        animate={{ height: opened ? "auto" : 0 }}
        transition={{ duration: reduceMotion ? 0 : 0.15 }}
        aria-hidden={!opened}
        inert={!opened}
        className="overflow-hidden"
      >
        <div
          ref={host}
          aria-label="Execution terminal"
          className="h-56 min-w-0 overflow-hidden bg-background p-2 text-foreground"
        />
      </motion.div>
    </section>
  );
}
