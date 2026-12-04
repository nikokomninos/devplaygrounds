import { test, expect } from "./fixtures";

for (const userAgent of ["Mozilla/5.0", "facebookexternalhit/1.1"]) {
  test(`public metadata is complete and query-safe for ${userAgent}`, async ({
    page,
    publicUsername,
  }) => {
    const response = await page.request.get("/?secret=hidden", {
      headers: { "User-Agent": userAgent },
    });
    const html = await response.text();
    await page.setContent(html);
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
      "content",
      "devplaygrounds",
    );
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      "href",
      "http://localhost:3000/",
    );
    await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute(
      "content",
      "summary_large_image",
    );
    const profile = await page.request.get(`/users/${publicUsername}`, {
      headers: { "User-Agent": userAgent },
    });
    await page.setContent(await profile.text());
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
      "content",
      `Browser Test (@${publicUsername}) | devplaygrounds`,
    );
    const missing = await page.request.get(
      "/playgrounds/00000000-0000-0000-0000-000000000000",
      { headers: { "User-Agent": "facebookexternalhit/1.1" } },
    );
    // Cache Components may already have streamed the response before notFound.
    expect([200, 404]).toContain(missing.status());
    await page.setContent(await missing.text());
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
      "content",
      "Playground not found | devplaygrounds",
    );
    await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute(
      "content",
      /noindex/,
    );
  });
}

test("public previews disappear after unpublishing and never contain source", async ({
  page,
  publicUsername,
}) => {
  const { django } = await import("./fixtures");
  const { randomUUID } = await import("node:crypto");
  const id = randomUUID();
  await django(
    `from api.models import User, Playground; from django.utils import timezone; Playground.objects.create(id='${id}',author=User.objects.get(username='${publicUsername}'),title='Public title',description='Public description',source='SECRET_SOURCE',markdown='SECRET_DOCS',arguments='SECRET_ARGS',status='PUBLISHED',public_version=1,published_at=timezone.now())`,
  );
  const read = async () => {
    const response = await page.request.get(`/playgrounds/${id}`, {
      headers: { "User-Agent": "facebookexternalhit/1.1" },
    });
    await page.setContent(await response.text());
    return page.locator(
      'meta[property^="og:"],meta[name^="twitter:"],meta[name="description"]',
    );
  };
  const publicTags = await read();
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
    "content",
    "Public title | devplaygrounds",
  );
  expect(
    await publicTags.evaluateAll((es) =>
      es.map((e) => e.getAttribute("content")).join(" "),
    ),
  ).not.toMatch(/SECRET_SOURCE|SECRET_DOCS|SECRET_ARGS/);
  await django(
    `from api.models import Playground; Playground.objects.filter(id='${id}').update(status='DRAFT',public_version=None)`,
  );
  await read();
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
    "content",
    "Playground not found | devplaygrounds",
  );
  await django(
    `from api.models import Playground; Playground.objects.filter(id='${id}').delete()`,
  );
  await read();
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
    "content",
    "Playground not found | devplaygrounds",
  );
});

test("generic routes omit query metadata and share image loads at the approved dimensions", async ({
  page,
}) => {
  for (const path of [
    "/browse?tag=SECRET_QUERY",
    "/search?q=SECRET_QUERY",
    "/sign-in?redirect_url=SECRET_QUERY",
  ]) {
    const response = await page.request.get(path, {
      headers: { "User-Agent": "facebookexternalhit/1.1" },
    });
    await page.setContent(await response.text());
    const values = await page
      .locator('meta,link[rel="canonical"]')
      .evaluateAll((es) =>
        es
          .map((e) => e.getAttribute("content") || e.getAttribute("href"))
          .join(" "),
      );
    expect(values).not.toContain("SECRET_QUERY");
    if (!path.startsWith("/browse")) {
      await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute(
        "content",
        /noindex/,
      );
      await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);
    }
  }
  const image = await page.request.get("/share.png");
  expect(image.ok()).toBe(true);
  const png = await image.body();
  expect(png.readUInt32BE(16)).toBe(1200);
  expect(png.readUInt32BE(20)).toBe(630);
});

test.describe("owner share privacy", () => {
  test.skip(
    !process.env.PLAYWRIGHT_AUTH_STATE,
    "Requires a disposable owner session.",
  );
  test.use({ storageState: process.env.PLAYWRIGHT_AUTH_STATE });
  test("an owner cannot expose draft metadata through its public URL", async ({
    page,
  }) => {
    await page.goto("/dashboard");
    await page
      .getByRole("button", { name: "Open user menu", exact: true })
      .waitFor();
    const created = await page.request.post("/api/playgrounds", {
      data: {
        request_id: crypto.randomUUID(),
        title: "SECRET_OWNER_DRAFT",
        description: "SECRET_OWNER_DESCRIPTION",
        source: "int main() {}",
      },
    });
    expect(created.status()).toBe(201);
    const draft = await created.json();
    expect(draft.id).toMatch(/^[0-9a-f-]{36}$/);
    try {
      const response = await page.request.get(`/playgrounds/${draft.id}`, {
        headers: { "User-Agent": "facebookexternalhit/1.1" },
      });
      await page.setContent(await response.text());
      await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
        "content",
        "Playground not found | devplaygrounds",
      );
      const content = await page
        .locator("meta")
        .evaluateAll((es) =>
          es.map((e) => e.getAttribute("content")).join(" "),
        );
      expect(content).not.toMatch(/SECRET_OWNER/);
    } finally {
      const { django } = await import("./fixtures");
      await django(
        `from api.models import Playground; Playground.objects.filter(id='${draft.id}',title='SECRET_OWNER_DRAFT').delete()`,
      );
    }
  });
});
