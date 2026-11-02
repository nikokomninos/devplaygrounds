import { test, expect } from "@playwright/test";

test.use({ reducedMotion: "reduce" });

test("desktop navigation stays in place while Clerk initializes", async ({
  page,
}) => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/clerk.browser.js*", async (route) => {
    await gate;
    await route.continue();
  });
  await page.goto("/", { waitUntil: "commit" });
  const theme = page.getByRole("button", { name: "Choose theme" });
  await expect(theme).toBeVisible();
  const before = await theme.boundingBox();
  release();
  await expect(
    page.getByRole("link", { name: "Sign in", exact: true }),
  ).toBeVisible();
  await page.waitForFunction("window.Clerk?.loaded === true");
  const after = await theme.boundingBox();
  expect(after!.x).toBeCloseTo(before!.x, 0);
  expect(after!.y).toBeCloseTo(before!.y, 0);
});

test("mobile navigation keeps its position through auth initialization", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/clerk.browser.js*", async (route) => {
    await gate;
    await route.continue();
  });
  await page.goto("/", { waitUntil: "commit" });
  const toggle = page.getByRole("button", { name: "Open navigation" });
  await expect(toggle).toBeVisible();
  const before = await toggle.boundingBox();
  release();
  await page.waitForFunction("window.Clerk?.loaded === true");
  const after = await toggle.boundingBox();
  expect(after!.x).toBeCloseTo(before!.x, 0);
  expect(after!.y).toBeCloseTo(before!.y, 0);
  await toggle.click();
  await expect(
    page.getByRole("button", { name: "Close navigation" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Sign In", exact: true }),
  ).toBeVisible();
});
