import { expect, test, vi } from "vitest";
import {
  createPlayground,
  updatePlayground,
  deletePlayground,
  getPlayground,
} from "@/lib/playground-api";

const content = {
  title: "Example",
  description: "",
  language: "cpp" as const,
  markdown: "",
  source: "",
  arguments: "",
  tags: [],
};

test("create retains caller request identity, updates send version, deletes accept an empty response", async () => {
  const fetch = vi
    .fn()
    .mockResolvedValue(
      Response.json({ id: "id", version: 1 }, { status: 201 }),
    );

  vi.stubGlobal("fetch", fetch);
  const result = await createPlayground({
    ...content,
    request_id: "stable-request",
  });

  expect(result).toMatchObject({ ok: true, status: 201, data: { version: 1 } });
  expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({
    ...content,
    request_id: "stable-request",
  });

  await updatePlayground("id", { ...content, version: 1 });
  expect(fetch.mock.calls[1][1].method).toBe("PUT");
  fetch.mockResolvedValueOnce(new Response(null, { status: 204 }));
  expect(await deletePlayground("id", 2)).toMatchObject({
    ok: true,
    status: 204,
  });

  expect(fetch.mock.calls[2][0]).toBe("/api/playgrounds/id?version=2");
});

test("validation, authentication, conflicts, deleted retries, and quota errors stay distinguishable", async () => {
  for (const [status, code] of [
    [400, "validation_error"],
    [401, "not_authenticated"],
    [403, "onboarding_required"],
    [404, "not_found"],
    [409, "version_conflict"],
    [409, "playground_limit"],
    [410, "playground_deleted"],
  ] as const) {
    const problem = {
      type: "about:blank",
      title: "Problem",
      status,
      code,
      detail: "Useful explanation",
      errors: { tags: { 0: ["Invalid tag."] } },
    };

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(Response.json(problem, { status })),
    );

    expect(
      await createPlayground({ ...content, request_id: "stable" }),
    ).toEqual({ ok: false, problem });
  }
});

test("malformed responses and network failures produce usable errors", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(new Response("bad gateway", { status: 502 })),
  );

  expect(await getPlayground("id")).toMatchObject({
    ok: false,
    problem: { status: 502 },
  });

  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
  expect(await getPlayground("id")).toMatchObject({
    ok: false,
    problem: { code: "network_error" },
  });
});
