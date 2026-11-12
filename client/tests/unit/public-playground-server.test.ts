// @vitest-environment node
import { expect, test, vi } from "vitest";
import {
  getPublicPlayground,
  listPublicPlaygrounds,
} from "@/lib/server/playgrounds";

vi.mock("server-only", () => ({}));
vi.mock("@clerk/nextjs/server", () => ({ auth: vi.fn() }));

test("public playground reads bypass account authentication and never cache content", async () => {
  vi.stubEnv("API_URL", "http://backend");
  const fetch = vi.fn().mockResolvedValue(Response.json({ id: "public" }));
  vi.stubGlobal("fetch", fetch);

  expect(await getPublicPlayground("public/id")).toMatchObject({
    ok: true,
    data: { id: "public" },
  });
  expect(fetch.mock.calls[0][0]).toBe(
    "http://backend/api/playgrounds/public%2Fid",
  );
  expect(fetch.mock.calls[0][1]).toMatchObject({ cache: "no-store" });
  expect(fetch.mock.calls[0][1].headers).toBeUndefined();
});

test("profile lists use the public paginated endpoint and preserve unavailable errors", async () => {
  vi.stubEnv("API_URL", "http://backend");
  const fetch = vi
    .fn()
    .mockResolvedValue(
      Response.json(
        { detail: "Not found.", code: "not_found" },
        { status: 404 },
      ),
    );
  vi.stubGlobal("fetch", fetch);

  expect(await listPublicPlaygrounds("reader/name", { page: 1 })).toMatchObject(
    { ok: false, problem: { status: 404 } },
  );
  expect(fetch.mock.calls[0][0]).toBe(
    "http://backend/api/users/reader%2Fname/playgrounds?page=1",
  );
  expect(fetch.mock.calls[0][1]).toMatchObject({ cache: "no-store" });
});
