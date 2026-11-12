import { expect, test, vi } from "vitest";
import { saveProfile } from "@/lib/profile-form";
import { profile } from "../fixtures/profiles";

test("saves JSON and preserves validation, session, and outage errors", async () => {
  const fetch = vi.fn().mockResolvedValue(Response.json(profile));
  vi.stubGlobal("fetch", fetch);
  const save = () => saveProfile("/api/me", "PATCH", { bio: "Hello" });
  expect((await save()).profile).toEqual(profile);
  expect(fetch).toHaveBeenCalledWith("/api/me", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: '{"bio":"Hello"}',
  });

  fetch.mockResolvedValue(
    Response.json({ bio: ["Too long."] }, { status: 400 }),
  );

  expect((await save()).errors.bio).toBe("Too long.");
  fetch.mockResolvedValue(Response.json({}, { status: 401 }));
  expect((await save()).signedOut).toBe(true);
  fetch.mockResolvedValue(Response.json({}, { status: 502 }));
  expect((await save()).errors.detail).toContain("Try again");
  fetch.mockRejectedValue(new Error("offline"));
  expect((await save()).errors.detail).toContain("connection");
});
