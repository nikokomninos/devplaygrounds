// @vitest-environment node
import { expect, test, vi } from "vitest";
import { getPlayground, listPlaygrounds } from "@/lib/server/playgrounds";
import { forwardToDjango } from "@/lib/server/django";
const { auth } = vi.hoisted(() => ({ auth: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@clerk/nextjs/server", () => ({ auth }));

test("terminal requests forward the editor-session header with the verified token", async () => {
  vi.stubEnv("API_URL", "http://backend");
  auth.mockResolvedValue({ getToken: async () => "token", userId: "author" });
  const fetch = vi
    .fn()
    .mockResolvedValue(Response.json({ id: "session" }, { status: 202 }));
  vi.stubGlobal("fetch", fetch);

  await forwardToDjango(
    "/api/executions",
    "POST",
    new Request("http://localhost/api/executions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Execution-Session": "editor-session",
        "X-Playground-Account": "author",
      },
      body: '{"source":"int main(){}"}',
    }),
  );

  expect(fetch.mock.calls[0][1].headers).toMatchObject({
    Authorization: "Bearer token",
    "X-Execution-Session": "editor-session",
  });
});

test("server reads go directly to Django with the current token and preserve private errors", async () => {
  vi.stubEnv("API_URL", "http://backend");
  auth.mockResolvedValue({ getToken: async () => "token" });
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json({ items: [], page: 1, size: 25, totalElements: 0 }),
    )
    .mockResolvedValueOnce(
      Response.json(
        { detail: "Not found.", code: "not_found" },
        { status: 404 },
      ),
    );

  vi.stubGlobal("fetch", fetch);
  expect(
    await listPlaygrounds({
      page: 1,
      size: 25,
      status: "DRAFT",
      language: "python",
    }),
  ).toMatchObject({ ok: true });

  expect(fetch.mock.calls[0][0]).toBe(
    "http://backend/api/me/playgrounds?status=DRAFT&language=python&page=1&size=25",
  );

  expect(fetch.mock.calls[0][1]).toMatchObject({
    cache: "no-store",
    headers: { Authorization: "Bearer token" },
  });

  expect(await getPlayground("missing/id")).toMatchObject({
    ok: false,
    problem: { status: 404, code: "not_found" },
  });

  expect(fetch.mock.calls[1][0]).toBe(
    "http://backend/api/me/playgrounds/missing%2Fid",
  );
});

test("anonymous identity bootstrap forwards only its private cookie and returns the signed visitor cookie", async () => {
  vi.stubEnv("API_URL", "http://backend");
  auth.mockResolvedValue({ getToken: async () => null, userId: null });
  const fetch = vi.fn().mockResolvedValue(
    new Response(null, {
      status: 204,
      headers: {
        "Set-Cookie":
          "execution_visitor=signed; Path=/api/executions; HttpOnly; SameSite=Lax",
      },
    }),
  );
  vi.stubGlobal("fetch", fetch);

  const response = await forwardToDjango(
    "/api/executions/identity",
    "POST",
    new Request("http://localhost/api/executions/identity", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: "unrelated=secret; execution_visitor=signed",
        "X-Execution-Session": "editor-session",
        "X-Anonymous-Visitor": "forged",
      },
      body: "{}",
    }),
  );

  expect(response.status).toBe(204);
  expect(fetch.mock.calls[0][1].headers).toMatchObject({
    Cookie: "execution_visitor=signed",
    "X-Execution-Session": "editor-session",
  });
  expect(fetch.mock.calls[0][1].headers).not.toHaveProperty("Authorization");
  expect(fetch.mock.calls[0][1].headers).not.toHaveProperty(
    "X-Anonymous-Visitor",
  );
  expect(response.headers.get("Set-Cookie")).toContain(
    "execution_visitor=signed",
  );
});
