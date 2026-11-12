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
  expect(
    (await page.getByRole("navigation").first().boundingBox())!.height,
  ).toBe(42);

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

test("desktop navigation uses compact controls and a structural bottom border", async ({
  page,
}) => {
  await page.goto("/");
  const theme = page.getByRole("button", { name: "Choose theme" });
  await expect(theme).toBeVisible();
  const target = await theme.boundingBox();
  expect(target!.height).toBe(28);
  expect(target!.width).toBe(28);
  expect(
    (await page.getByRole("navigation").first().boundingBox())!.height,
  ).toBe(48);

  expect(
    await page
      .getByRole("navigation")
      .first()
      .evaluate((element) => getComputedStyle(element).borderBottomWidth),
  ).toBe("1px");
});

test.describe("touch controls", () => {
  test.use({ hasTouch: true, viewport: { width: 1024, height: 768 } });
  test("navigation controls retain 44px targets", async ({ page }) => {
    await page.goto("/");
    const theme = page.getByRole("button", { name: "Choose theme" });
    await expect(theme).toBeVisible();
    const target = await theme.boundingBox();
    expect(target!.height).toBeGreaterThanOrEqual(44);
    expect(target!.width).toBeGreaterThanOrEqual(44);
  });
});

test("navigation opens on hover and keeps FAQ available without a filled hover surface", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "About", exact: true }).hover();
  const faq = page.getByRole("menuitem", { name: "FAQ" });
  await faq.hover();
  await expect(faq).toBeVisible();
  const typography = (element: HTMLElement | SVGElement) => ({
    size: getComputedStyle(element).fontSize,
    weight: getComputedStyle(element).fontWeight,
  });

  expect(await faq.evaluate(typography)).toEqual(
    await page
      .getByRole("button", { name: "About", exact: true })
      .evaluate(typography),
  );

  expect(
    await faq.evaluate((element) => getComputedStyle(element).backgroundColor),
  ).toBe("rgba(0, 0, 0, 0)");
});

test("theme trigger stays highlighted and clickable while its menu is open", async ({
  page,
}) => {
  await page.goto("/");
  const trigger = page.getByRole("button", { name: "Choose theme" });
  await trigger.click();
  await expect(trigger).toHaveAttribute("aria-expanded", "true");
  expect(
    await trigger.evaluate(
      (element) => getComputedStyle(element).backgroundColor,
    ),
  ).not.toBe("rgba(0, 0, 0, 0)");

  await trigger.hover();
  expect(
    await trigger.evaluate((element) => {
      const box = element.getBoundingClientRect();
      const hit = document.elementFromPoint(
        box.x + box.width / 2,
        box.y + box.height / 2,
      );

      return (
        hit?.closest("button") === element &&
        getComputedStyle(hit).cursor === "pointer"
      );
    }),
  ).toBe(true);

  await trigger.click();
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  expect(
    await trigger.evaluate(
      (element) => getComputedStyle(element).backgroundColor,
    ),
  ).toBe("rgba(0, 0, 0, 0)");
});
