// @vitest-environment node
import { expect, test, vi } from "vitest";
import { getPlayground, listPlaygrounds } from "@/lib/server/playgrounds";
const { auth } = vi.hoisted(() => ({ auth: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@clerk/nextjs/server", () => ({ auth }));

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
    await listPlaygrounds({ page: 1, size: 25, status: "DRAFT" }),
  ).toMatchObject({ ok: true });
  expect(fetch.mock.calls[0][0]).toBe(
    "http://backend/api/me/playgrounds?status=DRAFT&page=1&size=25",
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
