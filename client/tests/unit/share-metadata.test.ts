// @vitest-environment node
import { expect, test, vi } from "vitest";
import { publicOrigin, previewText, shareMetadata } from "@/lib/share-metadata";

test("production requires a trusted HTTPS origin", () => {
  expect(publicOrigin(undefined, false).href).toBe("http://localhost:3000/");
  expect(publicOrigin("https://example.com", true).href).toBe(
    "https://example.com/",
  );
  for (const value of [
    undefined,
    "http://example.com",
    "https://user@example.com",
    "https://example.com/path",
    "https://example.com?x=1",
    "https://example.com/#x",
  ]) {
    expect(() => publicOrigin(value, true)).toThrow();
  }
});

test("previews preserve inline-code text and truncate Unicode safely", () => {
  expect(previewText("Try `vector<int>`\n today")).toBe(
    "Try vector<int> today",
  );
  expect(previewText("😀".repeat(200))).toBe("😀".repeat(159) + "…");
  expect(
    Array.from(previewText("word ".repeat(100))).length,
  ).toBeLessThanOrEqual(160);
});

test("private metadata cannot inherit a public canonical or social URL", () => {
  vi.stubEnv("PUBLIC_ORIGIN", "https://example.com");
  const metadata = shareMetadata("Dashboard", "Private page", undefined, true);
  expect(metadata.robots).toEqual({ index: false, follow: false });
  expect(metadata.alternates).toEqual({ canonical: null });
  expect(metadata.openGraph).not.toHaveProperty("url");
});

vi.mock("server-only", () => ({}));
vi.mock("@clerk/nextjs/server", () => ({ auth: vi.fn() }));

test("public record previews never fall back to account reads", async () => {
  const { playgroundMetadata, profileMetadata } =
    await import("@/lib/server/share-metadata");
  vi.stubEnv("API_URL", "http://backend");
  const fetch = vi.fn().mockResolvedValue(
    Response.json({
      title: "Use `vector<int>`",
      description: "A public example",
      language: "cpp",
      language_label: "C++23",
      author: { username: "alice", display_name: "Alice" },
    }),
  );
  vi.stubGlobal("fetch", fetch);
  expect(await playgroundMetadata("example")).toMatchObject({
    title: "Use vector<int> | devplaygrounds",
    description: "A public example By Alice · C++23.",
  });
  expect(fetch.mock.calls[0][1].headers).toBeUndefined();
  fetch.mockResolvedValue(Response.json({}, { status: 404 }));
  await expect(playgroundMetadata("draft")).rejects.toThrow(
    "NEXT_HTTP_ERROR_FALLBACK;404",
  );
  await expect(profileMetadata("missing")).rejects.toThrow(
    "NEXT_HTTP_ERROR_FALLBACK;404",
  );
  fetch.mockResolvedValue(
    Response.json({
      username: "alice",
      display_name: "  Alice   Example ",
      bio: "",
    }),
  );
  expect(await profileMetadata("alice")).toMatchObject({
    title: "Alice Example (@alice) | devplaygrounds",
    description: "Explore playgrounds shared by @alice.",
  });
  fetch.mockRejectedValue(new Error("offline"));
  expect(await playgroundMetadata("example")).toMatchObject({
    title: "Playground unavailable | devplaygrounds",
    robots: { index: false },
  });
  expect(await profileMetadata("alice")).toMatchObject({
    title: "Profile unavailable | devplaygrounds",
    robots: { index: false },
  });
});
