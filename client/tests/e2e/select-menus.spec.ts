import { test, expect } from "@playwright/test";

test.beforeEach(async ({ page }, info) => {
  await page.addInitScript(
    (theme) => localStorage.setItem("theme", theme),
    info.project.use.colorScheme ?? "light",
  );
});

test("scope selection is explicit and Escape dismisses dropdown before mobile search", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/browse");
  await page.getByRole("button", { name: "Open search", exact: true }).click();
  const scope = page.getByRole("combobox", { name: "Search scope" });
  await scope.click();
  await expect(
    page.getByRole("option", { name: "All", exact: true }),
  ).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("End");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("listbox")).toHaveCount(0);
  await expect(scope).toBeFocused();
  await expect(scope).toHaveText("All", { useInnerText: true });
  await expect(
    page.getByRole("button", { name: "Back from search" }),
  ).toBeVisible();
  await scope.click();
  await page.getByRole("option", { name: "Title", exact: true }).click();
  await expect(page).toHaveURL(/\/browse$/);
  await expect(scope).toHaveText("Title", { useInnerText: true });
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("button", { name: "Open search", exact: true }),
  ).toBeVisible();
});

test("discovery selects retain immediate sorting and numeric pagination", async ({
  page,
}) => {
  await page.goto("/browse");
  await page.getByRole("combobox", { name: "Sort playgrounds" }).click();
  await page
    .getByRole("option", { name: "Recently Updated", exact: true })
    .click();
  await expect(page).toHaveURL(/sort=updated/);
  await page.getByRole("combobox", { name: "Results per page" }).click();
  await page.getByRole("option", { name: "25", exact: true }).click();
  await expect(page).toHaveURL(/size=25/);
});

test.describe("authenticated select callers", () => {
  test.use({ storageState: process.env.PLAYWRIGHT_AUTH_STATE });
  test.skip(
    !process.env.PLAYWRIGHT_AUTH_STATE,
    "Provide a disposable development session.",
  );
  test("dashboard and nested editor settings selects commit and preserve the dialog", async ({
    page,
  }) => {
    await page.goto("/dashboard");
    await expect(
      page.getByRole("status", { name: "Loading playgrounds", exact: true }),
    ).toHaveCount(0);
    await page.getByRole("combobox", { name: "Playgrounds per page" }).click();
    await page.getByRole("option", { name: "25", exact: true }).click();
    await expect(page).toHaveURL(/size=25/);
    await page.goto("/playgrounds/new");
    await page.getByRole("button", { name: "Cancel", exact: true }).click();
    await page
      .getByRole("button", { name: "Editor settings", exact: true })
      .click();
    for (const [label, option] of [
      ["Editor theme", "Nord"],
      ["Font size", "18px"],
      ["Indent width", "8 spaces"],
    ]) {
      await page.getByRole("combobox", { name: label, exact: true }).click();
      await page.getByRole("option", { name: option, exact: true }).click();
      await expect(
        page.getByRole("combobox", { name: label, exact: true }),
      ).toHaveText(option, { useInnerText: true });
    }
    await page.setViewportSize({ width: 390, height: 480 });
    await page
      .getByRole("combobox", { name: "Font size", exact: true })
      .click();
    const menu = page.getByRole("listbox");
    const bounds = (await menu.boundingBox())!;
    expect(bounds.x).toBeGreaterThanOrEqual(0);
    expect(bounds.y).toBeGreaterThanOrEqual(0);
    expect(bounds.y + bounds.height).toBeLessThanOrEqual(480);
    await page.getByRole("option", { name: "24px", exact: true }).click();
    await page
      .getByRole("combobox", { name: "Font size", exact: true })
      .click();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("listbox")).toHaveCount(0);
    await expect(page.getByRole("dialog")).toBeVisible();
    await expect(
      page.getByRole("combobox", { name: "Font size", exact: true }),
    ).toBeFocused();
    await page.screenshot({
      path: `test-results/select-${test.info().project.name}.png`,
    });
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });
});

test("keyboard typeahead commits explicitly and outside dismissal does not steal focus", async ({
  page,
}) => {
  await page.goto("/browse");
  const scope = page.locator('[role="combobox"][aria-label="Search scope"]');
  await scope.focus();
  await scope.press("Enter");
  await expect(
    page.getByRole("option", { name: "All", exact: true }),
  ).toBeFocused();
  await page.keyboard.type("Users");
  await expect(
    page.getByRole("option", { name: "Users", exact: true }),
  ).toBeFocused();
  await expect(scope).toHaveText("All", { useInnerText: true });
  await page.keyboard.press("Enter");
  await expect(page.getByRole("listbox")).toHaveCount(0);
  await expect(scope).toHaveText("Users", { useInnerText: true });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await scope.click();
  const list = page.getByRole("listbox");
  await expect(list).toHaveCSS("opacity", "1");
  await page.screenshot({
    path: `test-results/open-select-${test.info().project.name}.png`,
  });
  const query = page.locator(
    'input[aria-label="Search playgrounds and users"]',
  );
  const box = (await query.boundingBox())!;
  await page.mouse.click(box.x + 10, box.y + 10);
  await expect(list).toHaveCount(0);
  await expect(scope).not.toBeFocused();
  await expect(scope).toHaveText("Users", { useInnerText: true });
});

test("touch selection uses the styled list", async ({ browser }) => {
  const context = await browser.newContext({
    hasTouch: true,
    viewport: { width: 390, height: 844 },
    baseURL: "http://localhost:3000",
  });
  try {
    const page = await context.newPage();
    await page.goto("/browse");
    await page.getByRole("button", { name: "Open search", exact: true }).tap();
    await page.getByRole("combobox", { name: "Search scope" }).tap();
    await expect(
      page.getByRole("option", { name: "Title", exact: true }),
    ).toHaveCSS("min-height", "32px");
    await page.getByRole("option", { name: "Title", exact: true }).tap();
    await expect(
      page.getByRole("combobox", { name: "Search scope" }),
    ).toHaveText("Title", { useInnerText: true });
  } finally {
    await context.close();
  }
});

test("select text stays vertically centered in closed triggers", async ({
  page,
}) => {
  await page.goto("/browse");
  for (const name of ["Search scope", "Sort playgrounds", "Results per page"]) {
    const control = page.getByRole("combobox", { name, exact: true });
    await expect(control).toHaveCSS("cursor", "pointer");
    const trigger = (await control.boundingBox())!;
    const value = (await control
      .locator('[data-slot="select-value"]')
      .boundingBox())!;
    expect(
      Math.abs(value.y + value.height / 2 - (trigger.y + trigger.height / 2)),
    ).toBeLessThan(1);
  }
});
