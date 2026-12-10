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
  expect(target!.height).toBe(24);
  expect(target!.width).toBe(24);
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
  test("shared theme control uses 32px on touch", async ({ page }) => {
    await page.goto("/");
    const theme = page.getByRole("button", { name: "Choose theme" });
    await expect(theme).toBeVisible();
    const target = await theme.boundingBox();
    expect(target!.height).toBe(32);
    expect(target!.width).toBe(32);
  });
});

test("About and FAQ are absent from desktop and mobile navigation", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: "About", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: "Browse", exact: true }),
  ).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Open navigation" }).click();
  const menu = page.getByRole("dialog", { name: "Mobile navigation" });
  await expect(
    menu.getByRole("button", { name: "About", exact: true }),
  ).toHaveCount(0);
  await expect(
    menu.getByRole("link", { name: "FAQ", exact: true }),
  ).toHaveCount(0);
  await expect(
    menu.getByRole("link", { name: "Browse", exact: true }),
  ).toBeVisible();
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

test("mobile navigation contains focus, dismisses nested search first, and releases the page", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/browse");
  const trigger = page.getByRole("button", { name: "Open navigation" });
  const search = page.getByRole("button", { name: "Open search" });

  for (const [control, iconSize] of [
    [trigger, "24px"],
    [search, "20px"],
  ] as const) {
    const box = await control.boundingBox();
    expect(box!.width).toBe(44);
    expect(box!.height).toBe(44);
    expect(
      await control
        .locator("svg")
        .evaluate((element) => getComputedStyle(element).width),
    ).toBe(iconSize);
  }

  await trigger.click();
  const menu = page.getByRole("dialog", {
    name: "Mobile navigation",
    exact: true,
  });
  await expect(
    menu.getByRole("link", { name: "Browse", exact: true }),
  ).toBeFocused();
  expect(
    await menu
      .getByRole("link", { name: "Browse", exact: true })
      .evaluate((element) => ({
        height: element.getBoundingClientRect().height,
        font: getComputedStyle(element).fontSize,
        border: getComputedStyle(element).borderBottomWidth,
      })),
  ).toEqual({ height: 65, font: "16px", border: "1px" });
  await expect(page.getByRole("main")).toHaveCount(0);

  for (let i = 0; i < 12; i++) {
    await page.keyboard.press("Tab");
    expect(
      await menu.evaluate((element) =>
        element.contains(document.activeElement),
      ),
    ).toBe(true);
  }

  for (let i = 0; i < 12; i++) {
    await page.keyboard.press("Shift+Tab");
    expect(
      await menu.evaluate((element) =>
        element.contains(document.activeElement),
      ),
    ).toBe(true);
  }

  const searchTrigger = menu.getByRole("button", { name: "Open search" });
  await searchTrigger.click();
  await expect(menu).toHaveCount(0);
  await expect(
    page.getByRole("textbox", { name: "Search playgrounds and users" }),
  ).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Open search" })).toBeFocused();
  await trigger.click();
  await menu.getByRole("button", { name: "Theme", exact: true }).click();
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await expect(page.getByRole("main")).toBeVisible();

  await trigger.click();
  await menu.getByRole("button", { name: "Theme", exact: true }).click();
  await menu.getByRole("button", { name: "Light", exact: true }).click();
  await expect(menu).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await trigger.click();
  await page.setViewportSize({ width: 1024, height: 768 });
  await expect(menu).toHaveCount(0);
  await expect(page.getByRole("main")).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  await trigger.click();
  await menu.getByRole("link", { name: "devplaygrounds", exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(menu).toHaveCount(0);
  await expect(trigger).not.toBeFocused();
});

test.describe("authenticated mobile navigation", () => {
  test.skip(
    !process.env.PLAYWRIGHT_AUTH_STATE,
    "Provide the disposable development session.",
  );
  test.use({
    storageState: process.env.PLAYWRIGHT_AUTH_STATE,
    viewport: { width: 390, height: 844 },
  });

  test("account Escape dismisses only the popover", async ({ page }) => {
    await page.goto("/dashboard");
    await page.getByRole("button", { name: "Open navigation" }).click();
    const menu = page.getByRole("dialog", {
      name: "Mobile navigation",
      exact: true,
    });
    const account = menu.getByRole("button", { name: "Open user menu" });
    await account.click();
    await expect(page.getByText("My profile", { exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByText("My profile", { exact: true })).toHaveCount(0);
    await expect(menu).toBeVisible();
    await expect(account).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);
  });

  test("account actions remain clickable and keyboard reachable inside navigation", async ({
    page,
  }) => {
    await page.goto("/dashboard");
    await page.getByRole("button", { name: "Open navigation" }).click();
    const menu = page.getByRole("dialog", {
      name: "Mobile navigation",
      exact: true,
    });
    await menu.getByRole("button", { name: "Open user menu" }).click();
    const profile = page.getByText("My profile", { exact: true });
    await profile.focus();
    await expect(profile).toBeFocused();
    await page.getByText("Manage account", { exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Profile details", exact: true }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Close modal", exact: true })
      .click();
    await expect(menu).toBeVisible();
    await menu.getByRole("button", { name: "Open user menu" }).click();
    await profile.click();
    await expect(page).toHaveURL(/\/profile$/);
    await expect(menu).toHaveCount(0);
  });

  test("cancelling guarded navigation closes the menu and preserves edits", async ({
    page,
  }) => {
    await page.goto("/dashboard");
    const created = await page.request.post("/api/playgrounds", {
      data: {
        request_id: crypto.randomUUID(),
        title: "Mobile guard check",
        source: "int main() {}",
      },
    });
    expect(created.status()).toBe(201);
    const saved = await created.json();
    try {
      await page.goto(`/playgrounds/${saved.id}/edit`);
      const source = page.getByRole("textbox", { name: "C++ source code" });
      await source.focus();
      await page.keyboard.type("// unsaved");
      await page.getByRole("button", { name: "Open navigation" }).click();
      const menu = page.getByRole("dialog", {
        name: "Mobile navigation",
        exact: true,
      });
      await menu.getByRole("link", { name: "Browse", exact: true }).click();
      const confirmation = page.getByRole("alertdialog");
      await expect(confirmation).toBeVisible();
      await expect(menu).toHaveCount(0);
      await confirmation
        .getByRole("button", { name: "Cancel", exact: true })
        .click();
      await expect(confirmation).toHaveCount(0);
      await expect(page).toHaveURL(new RegExp(`${saved.id}/edit$`));
      await expect(
        page.getByRole("button", { name: "Open navigation" }),
      ).toBeFocused();
      await expect(source).toHaveValue(/unsaved/);
      await page.getByRole("button", { name: "Open search" }).click();
      const query = page.getByRole("textbox", {
        name: "Search playgrounds and users",
      });
      await query.fill("guarded query");
      await page.getByRole("button", { name: "Submit search" }).click();
      await expect(confirmation).toBeVisible();
      await page
        .getByRole("search", { includeHidden: true })
        .evaluate((element) => {
          (element as HTMLFormElement).requestSubmit();
          (element as HTMLFormElement).requestSubmit();
        });
      await expect(confirmation).toHaveCount(1);
      await page.keyboard.press("Escape");
      await expect(confirmation).toHaveCount(0);
      await expect(query).toHaveValue("guarded query");
      await expect(query).toBeFocused();
      await expect(
        page.getByRole("button", { name: "Back from search" }),
      ).toBeVisible();
      await expect(source).toHaveValue(/unsaved/);
      await page.getByRole("button", { name: "Submit search" }).click();
      await confirmation
        .getByRole("button", { name: "Continue", exact: true })
        .click();
      await expect(page).toHaveURL(/\/search\?q=guarded\+query&scope=all$/);
      await expect(
        page.getByRole("button", { name: "Back from search" }),
      ).toHaveCount(0);
    } finally {
      await page.request.delete(
        `/api/playgrounds/${saved.id}?version=${saved.version}`,
      );
    }
  });
});

test("mobile search stays pinned, retains input, and hands off to desktop", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/browse");
  await page.getByRole("button", { name: "Open navigation" }).click();
  await page
    .getByRole("dialog", { name: "Mobile navigation", exact: true })
    .getByRole("button", { name: "Open search" })
    .click();
  const input = page.getByRole("textbox", {
    name: "Search playgrounds and users",
  });
  const back = page.getByRole("button", { name: "Back from search" });
  await expect(input).toBeFocused();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("main")).toBeVisible();
  await expect(
    page.getByRole("link", { name: "devplaygrounds", exact: true }),
  ).toHaveCount(0);
  await input.fill("concept");
  await page.getByRole("combobox", { name: "Search scope" }).click();
  await page.getByRole("option", { name: "Title", exact: true }).click();
  const queryBox = await input.locator("..").boundingBox();
  const scopeBox = await page
    .getByRole("combobox", { name: "Search scope" })
    .boundingBox();
  expect(scopeBox!.y).toBeGreaterThanOrEqual(queryBox!.y);
  expect(scopeBox!.y + scopeBox!.height).toBeLessThanOrEqual(
    queryBox!.y + queryBox!.height,
  );
  expect(
    await input.evaluate((element) => getComputedStyle(element).fontSize),
  ).toBe("12px");
  expect(
    await page
      .locator("header")
      .filter({ has: page.getByRole("search") })
      .boundingBox()
      .then((box) => box!.height),
  ).toBeLessThan(80);
  expect(
    await page
      .getByRole("main")
      .boundingBox()
      .then((box) => box!.y),
  ).toBeGreaterThanOrEqual(scopeBox!.y + scopeBox!.height);
  await page.evaluate(() => window.scrollTo(0, 400));
  await expect
    .poll(() =>
      page
        .locator("header")
        .filter({ has: page.getByRole("search") })
        .boundingBox()
        .then((box) => Math.round(box!.y)),
    )
    .toBe(0);
  await page.getByRole("heading", { name: "Playgrounds", exact: true }).click();
  await expect(back).toBeVisible();
  await input.focus();
  await page.setViewportSize({ width: 1024, height: 768 });
  await expect(back).toHaveCount(0);
  await expect(input).toHaveValue("concept");
  await expect(input).toBeFocused();
  await expect(page.getByRole("combobox", { name: "Search scope" })).toHaveText(
    "Title",
    { useInnerText: true },
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole("button", { name: "Open search" })).toBeVisible();
  await page.getByRole("button", { name: "Open search" }).click();
  await expect(input).toHaveValue("concept");
  await back.click();
  await expect(page.getByRole("button", { name: "Open search" })).toBeFocused();
  await page.getByRole("button", { name: "Open search" }).click();
  await page.getByRole("combobox", { name: "Search scope" }).click();
  await page.keyboard.press("Escape");
  await expect(back).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(back).toHaveCount(0);
  await page.getByRole("button", { name: "Open search" }).click();
  await input.press("Enter");
  await expect(page).toHaveURL(/\/search\?q=concept&scope=title$/);
  await expect(back).toHaveCount(0);
  await expect(
    page.getByLabel("Search playgrounds and users", { exact: true }),
  ).not.toBeFocused();
  await page.getByRole("button", { name: "Open search" }).click();
  await input.fill("   ");
  await page.getByRole("button", { name: "Submit search" }).click();
  await expect(page).toHaveURL(/\/browse$/);
  await expect(back).toHaveCount(0);
});

test("closing mobile search fades out before restoring the normal header", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/browse");
  await page.getByRole("button", { name: "Open search" }).click();
  await expect
    .poll(() =>
      page
        .getByRole("search")
        .evaluate((element) => Number(getComputedStyle(element).opacity)),
    )
    .toBe(1);
  const samples = await page.evaluate(async () => {
    const form = document.querySelector<HTMLFormElement>(
      'form[role="search"]',
    )!;
    document
      .querySelector<HTMLButtonElement>('[aria-label="Back from search"]')!
      .click();
    const values: number[] = [];

    for (let frame = 0; frame < 12; frame++) {
      await new Promise(requestAnimationFrame);
      if (document.querySelector("[data-mobile-search-open]"))
        values.push(Number(getComputedStyle(form).opacity));
    }

    return values;
  });
  expect(samples.some((opacity) => opacity < 0.9)).toBe(true);
  await expect(
    page.getByRole("button", { name: "Back from search" }),
  ).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Open search" })).toBeFocused();
});
