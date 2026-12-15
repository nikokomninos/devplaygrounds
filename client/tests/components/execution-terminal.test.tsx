import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import ExecutionTerminal from "@/components/Playgrounds/ExecutionTerminal";

vi.mock("@xterm/xterm", () => ({
  Terminal: class {
    rows = 12;
    cols = 80;
    options = {};
    parser = { registerOscHandler: vi.fn() };
    loadAddon() {}
    open() {}
    onData() {}
    onResize() {}
    reset() {}
    dispose() {}
    write(_bytes: Uint8Array, callback: () => void) {
      callback();
    }
  },
}));

vi.mock("@xterm/addon-fit", () => ({
  FitAddon: class {
    fit() {}
  },
}));

test.each([409, 503])(
  "handles terminal ticket status %s after a short run finishes",
  async (ticketStatus) => {
    vi.stubGlobal("scrollTo", vi.fn());
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        disconnect() {}
      },
    );
    const running = {
      id: "short-run",
      state: "RUNNING",
      phase: "RUNNING",
      outcome: "",
      events: [],
      done: false,
      cancel_requested: false,
      runtime_started_at: new Date().toISOString(),
      runtime_seconds: 120,
    };
    const completed = {
      ...running,
      state: "COMPLETED",
      done: true,
      outcome: "SUCCESS",
      events: [{ type: "diagnostics", data: btoa("Captured output") }],
    };
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith("/events")) {
        return new Response(`data: ${JSON.stringify(running)}\n\n`);
      }

      if (url.endsWith("/terminal-ticket")) {
        return Response.json(
          { detail: "Execution state changed. Refresh its status." },
          { status: ticketStatus },
        );
      }

      return Response.json(init?.method === "GET" ? completed : running);
    });
    vi.stubGlobal("fetch", fetchMock);
    render(
      <ExecutionTerminal
        accountId="author"
        source="int main() {}"
        arguments=""
        disabled={false}
        argumentsControl={null}
      />,
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Run" }),
    );
    await waitFor(() =>
      expect(screen.getByText("Finished successfully.")).toBeVisible(),
    );
    if (ticketStatus === 409) {
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    } else {
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Execution state changed. Refresh its status.",
      );
    }
    expect(screen.getByText("Captured output")).toBeVisible();
    expect(
      fetchMock.mock.calls.some(
        ([, init]) => init?.body === JSON.stringify({ type: "stop" }),
      ),
    ).toBe(ticketStatus !== 409);
  },
);
