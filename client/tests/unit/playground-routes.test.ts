// @vitest-environment node
import { beforeEach, expect, test, vi } from "vitest";
import { POST } from "@/app/api/playgrounds/route";
import { POST as onboard } from "@/app/api/auth/onboarding/route";
import { GET as list } from "@/app/api/me/playgrounds/route";
import { GET as read } from "@/app/api/me/playgrounds/[id]/route";
import { PUT, DELETE } from "@/app/api/playgrounds/[id]/route";
import { GET as languages } from "@/app/api/languages/route";

const { auth, getToken } = vi.hoisted(() => ({
  auth: vi.fn(),
  getToken: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@clerk/nextjs/server", () => ({ auth }));

beforeEach(() => {
  vi.stubEnv("API_URL", "http://backend");
  auth.mockResolvedValue({ getToken });
  getToken.mockResolvedValue("session-token");
});

test("draft creation forwards the current Clerk token and body without exposing credentials", async () => {
  vi.stubEnv("API_URL", "http://backend");
  auth.mockResolvedValue({ getToken });
  getToken.mockResolvedValue("session-token");
  const saved = { id: "draft-id", version: 1 };
  const fetch = vi
    .fn()
    .mockResolvedValue(Response.json(saved, { status: 201 }));

  vi.stubGlobal("fetch", fetch);
  const body = JSON.stringify({ request_id: "creation-id", title: "Draft" });
  const response = await POST(
    new Request("http://localhost:3000/api/playgrounds", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
    }),
  );

  expect(fetch).toHaveBeenCalledWith(
    "http://backend/api/playgrounds",
    expect.objectContaining({
      method: "POST",
      body,
      cache: "no-store",
      headers: {
        Authorization: "Bearer session-token",
        "Content-Type": "application/json",
      },
    }),
  );

  expect(response.status).toBe(201);
  expect(await response.json()).toEqual(saved);
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  expect(response.headers.has("Authorization")).toBe(false);
  expect(response.headers.has("Set-Cookie")).toBe(false);
});

test("proxy preserves backend Problem Details and authentication challenges", async () => {
  const problem = {
    type: "about:blank",
    title: "Unauthorized",
    status: 401,
    detail: "Expired session.",
    code: "authentication_failed",
  };

  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      Response.json(problem, {
        status: 401,
        headers: {
          "Content-Type": "application/problem+json",
          "WWW-Authenticate": "Bearer",
        },
      }),
    ),
  );

  const response = await POST(
    new Request("http://localhost:3000/api/playgrounds", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    }),
  );

  expect(response.status).toBe(401);
  expect(response.headers.get("Content-Type")).toBe("application/problem+json");
  expect(response.headers.get("WWW-Authenticate")).toBe("Bearer");
  expect(await response.json()).toEqual(problem);
});

test("local draft errors use Problem Details while profile errors retain their contract", async () => {
  getToken.mockResolvedValue(null);
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  const request = () =>
    new Request("http://localhost:3000/api/playgrounds", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });

  const response = await POST(request());
  expect(response.status).toBe(401);
  expect(response.headers.get("Content-Type")).toBe("application/problem+json");
  expect(await response.json()).toMatchObject({
    status: 401,
    code: "not_authenticated",
  });

  expect(fetch).not.toHaveBeenCalled();
  const existing = await onboard(request());
  expect(await existing.json()).toEqual({ detail: "Sign in required." });
  expect(existing.headers.get("Content-Type")).toBe("application/json");
});

test("list, read, update, and bodyless delete forward encoded paths and query parameters", async () => {
  const fetch = vi
    .fn()
    .mockImplementation(() => Promise.resolve(Response.json({ version: 2 })));

  vi.stubGlobal("fetch", fetch);
  await list(
    new Request(
      "http://localhost:3000/api/me/playgrounds?status=DRAFT&page=1&size=25",
    ),
  );

  expect(fetch.mock.calls.at(-1)?.[0]).toBe(
    "http://backend/api/me/playgrounds?status=DRAFT&page=1&size=25",
  );

  const context = { params: Promise.resolve({ id: "draft/id" }) };
  await read(
    new Request("http://localhost:3000/api/me/playgrounds/draft"),
    context,
  );

  expect(fetch.mock.calls.at(-1)?.[0]).toBe(
    "http://backend/api/me/playgrounds/draft%2Fid",
  );

  await PUT(
    new Request("http://localhost:3000/api/playgrounds/draft", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: '{"version":1}',
    }),
    context,
  );

  expect(fetch.mock.calls.at(-1)?.[1]).toMatchObject({
    method: "PUT",
    body: '{"version":1}',
  });

  fetch.mockResolvedValueOnce(new Response(null, { status: 204 }));
  const deleted = await DELETE(
    new Request("http://localhost:3000/api/playgrounds/draft?version=2", {
      method: "DELETE",
    }),
    context,
  );

  expect(fetch.mock.calls.at(-1)?.[0]).toBe(
    "http://backend/api/playgrounds/draft%2Fid?version=2",
  );

  expect(deleted.status).toBe(204);
  expect(await deleted.text()).toBe("");
});

test("public language metadata does not require a Clerk session", async () => {
  auth.mockRejectedValue(new Error("No session"));
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json([])));
  expect((await languages()).status).toBe(200);
  expect(auth).not.toHaveBeenCalled();
});

test("same-origin mutations use the public Host when Next binds to Docker's internal address", async () => {
  const fetch = vi
    .fn()
    .mockResolvedValue(Response.json({ id: "draft" }, { status: 201 }));

  vi.stubGlobal("fetch", fetch);
  const response = await POST(
    new Request("http://0.0.0.0:3000/api/playgrounds", {
      method: "POST",
      headers: {
        Host: "localhost:3000",
        Origin: "http://localhost:3000",
        "Content-Type": "application/json",
      },
      body: "{}",
    }),
  );

  expect(response.status).toBe(201);
  expect(fetch).toHaveBeenCalledOnce();
});

test("an internal request URL does not allow a foreign Origin or a spoofed forwarded host", async () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  const response = await POST(
    new Request("http://0.0.0.0:3000/api/playgrounds", {
      method: "POST",
      headers: {
        Host: "localhost:3000",
        Origin: "https://other.example",
        "X-Forwarded-Host": "other.example",
        "Content-Type": "application/json",
      },
      body: "{}",
    }),
  );

  expect(response.status).toBe(403);
  expect(fetch).not.toHaveBeenCalled();
});

test.each([
  ["https://app.example", 201],
  ["http://app.example", 403],
  ["https://other.example", 403],
])(
  "proxied mutations from %s use the configured public origin",
  async (origin, status) => {
    vi.stubEnv("PUBLIC_ORIGIN", "https://app.example");
    const fetch = vi.fn().mockResolvedValue(Response.json({}, { status: 201 }));

    vi.stubGlobal("fetch", fetch);
    const response = await POST(
      new Request("http://localhost:3000/api/playgrounds", {
        method: "POST",
        headers: {
          Host: "app.example",
          Origin: origin,
          "X-Forwarded-Host": new URL(origin).host,
          "X-Forwarded-Proto": new URL(origin).protocol.slice(0, -1),
          "Content-Type": "application/json",
        },
        body: "{}",
      }),
    );

    expect(response.status).toBe(status);
    expect(fetch).toHaveBeenCalledTimes(status === 201 ? 1 : 0);
  },
);

test("mutations reject cross-origin requests and simple form bodies before requesting a token", async () => {
  for (const request of [
    new Request("http://localhost:3000/api/playgrounds", {
      method: "POST",
      body: "title=bad",
    }),
    new Request("http://localhost:3000/api/playgrounds", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "https://other.example",
      },
      body: "{}",
    }),
  ]) {
    const response = await POST(request);
    expect([403, 415]).toContain(response.status);
  }

  expect(auth).not.toHaveBeenCalled();
});

test("a session switch is rejected before a mutation can be forwarded under the wrong account", async () => {
  auth.mockResolvedValue({ getToken, userId: "different-account" });
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  const response = await POST(
    new Request("http://localhost:3000/api/playgrounds", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Playground-Account": "original-account",
      },
      body: "{}",
    }),
  );

  expect(response.status).toBe(403);
  expect(await response.json()).toMatchObject({ code: "account_changed" });
  expect(fetch).not.toHaveBeenCalled();
});

test("backend outages expose a generic Problem Details error without leaking transport details", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockRejectedValue(new Error("internal host secret")),
  );

  const response = await POST(
    new Request("http://localhost:3000/api/playgrounds", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    }),
  );

  expect(response.status).toBe(502);
  expect(await response.json()).toMatchObject({
    code: "api_unavailable",
    detail: "API unavailable.",
  });
});

test("Django catch-all runs only after authenticated dynamic routes", async () => {
  const config = (await import("@/next.config")).default;
  const rewrites = await config.rewrites!();
  expect(rewrites).toEqual({
    beforeFiles: [
      {
        source: "/ws/executions/:id",
        destination: "http://backend/ws/executions/:id",
      },
    ],
    fallback: [
      { source: "/api/:path*", destination: "http://backend/api/:path*" },
    ],
  });
});
