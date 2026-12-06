import { test, expect } from "@playwright/test";

for (const theme of ["light", "dark"]) {
  for (const width of [320, 390, 800, 1280]) {
    test(`landing page is readable at ${width}px in ${theme}`, async ({
      page,
      browserName,
    }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.addInitScript(
        (theme) => localStorage.setItem("theme", theme),
        theme,
      );
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto("/");

      await expect(
        page.getByRole("heading", {
          name: "Explore code & share what you know",
        }),
      ).toBeVisible();
      const browse = page
        .getByRole("link", { name: "Learn by experimenting", exact: true })
        .first();
      const create = page.getByRole("link", {
        name: "Share what you know",
        exact: true,
      });
      await expect(browse).toHaveAttribute("href", "/browse");
      await expect(create).toHaveAttribute("href", "/playgrounds/new");
      await expect(
        page.getByRole("heading", {
          name: "Learn by experimenting",
          exact: true,
        }),
      ).toBeVisible();
      await expect(
        page.getByRole("heading", { name: "Share what you know", exact: true }),
      ).toBeVisible();
      await expect(
        page
          .getByRole("region", { name: "Example playground preview" })
          .getByText("Total: $29", { exact: true }),
      ).toBeVisible();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      const intro = await page
        .getByRole("region", { name: "Explore code & share what you know" })
        .boundingBox();
      const preview = page.getByRole("region", {
        name: "Example playground preview",
      });
      const illustration = await preview.boundingBox();

      expect(illustration!.y).toBeGreaterThanOrEqual(intro!.y + intro!.height);
      expect(
        Math.abs(illustration!.x + illustration!.width / 2 - width / 2),
      ).toBeLessThan(1);
      await expect(page.getByRole("searchbox")).toHaveCount(0);

      await expect(preview.getByRole("link")).toHaveCount(0);
      await expect(preview.getByRole("button")).toHaveCount(0);
      await expect(
        page.getByText("Explore and run code without an account.", {
          exact: false,
        }),
      ).toHaveCount(0);

      const appearance = (element: HTMLElement | SVGElement) => {
        const style = getComputedStyle(element);
        return {
          height: element.getBoundingClientRect().height,
          font: style.fontSize,
        };
      };
      expect(await browse.evaluate(appearance)).toEqual(
        await create.evaluate(appearance),
      );

      await create.focus();
      await expect(create).toBeFocused();
      await page.keyboard.press(
        browserName === "webkit" ? "Alt+Shift+Tab" : "Shift+Tab",
      );
      await expect(browse).toBeFocused();
      await expect(browse).toHaveCSS("outline-style", "solid");
      await page.keyboard.press(browserName === "webkit" ? "Alt+Tab" : "Tab");
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(
        /\/sign-in\?redirect_url=%2Fplaygrounds%2Fnew/,
        { timeout: 15000 },
      );
    });
  }
}

test.describe("signed-in homepage routing", () => {
  test.skip(
    !process.env.PLAYWRIGHT_AUTH_STATE,
    "Requires a disposable signed-in session.",
  );
  test.use({ storageState: process.env.PLAYWRIGHT_AUTH_STATE });

  test("landing stays accessible after sign-in and onboarding preserves explicit Create", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(
      page.getByRole("heading", { name: "Explore code & share what you know" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Open user menu", exact: true }),
    ).toBeVisible();
    await page.goto("/dashboard");
    await page
      .getByRole("navigation", { name: "Playground filters" })
      .waitFor();
    await page
      .getByRole("link", { name: "devplaygrounds", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "Explore code & share what you know" }),
    ).toBeVisible();
    await page.goto("/onboarding?returnTo=%2Fplaygrounds%2Fnew");
    await expect(page).toHaveURL(/\/playgrounds\/new$/);
    await page.goto("/onboarding?returnTo=%2F%2Fevil.example");
    await expect(page).toHaveURL(/\/dashboard$/);
  });
});

test("example animation updates the total, pauses, and resumes without shifting the preview", async ({
  page,
}) => {
  await page.goto("/");
  const preview = page.getByRole("region", {
    name: "Example playground preview",
  });
  await preview.scrollIntoViewIfNeeded();
  const before = await preview.boundingBox();

  const editedLine = preview
    .locator("pre")
    .first()
    .locator("span.block")
    .nth(5);
  await preview
    .getByRole("button", { name: "Pause example animation" })
    .click();
  await page.clock.install();
  await preview.getByRole("button", { name: "Play example animation" }).click();
  await page.clock.runFor(3000);
  await expect(editedLine).toHaveText("    int third = 5");
  await page.clock.runFor(200);
  await expect(editedLine).toHaveText("    int third = ");
  await page.clock.runFor(250);
  await expect(editedLine).toHaveText("    int third = 9");
  await page.clock.runFor(200);
  await expect(editedLine).toHaveText("    int third = 9;");
  await page.clock.runFor(1000);
  await expect(preview.getByText("Running…", { exact: true })).toBeVisible();
  await page.clock.runFor(1200);
  await expect(preview.getByText("Total: $29", { exact: true })).toBeVisible();
  await preview
    .getByRole("button", { name: "Pause example animation" })
    .click();
  await page.clock.runFor(15000);
  await expect(preview.getByText("Total: $29", { exact: true })).toBeVisible();
  expect((await preview.boundingBox())!.height).toBe(before!.height);

  await preview.getByRole("button", { name: "Play example animation" }).click();
  await page.clock.runFor(6600);
  await expect(preview.getByText("Total: $25", { exact: true })).toBeVisible();
});
