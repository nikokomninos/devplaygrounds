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
      await page.goto("/");

      await expect(
        page.getByRole("heading", {
          name: "Explore code & share what you know",
        }),
      ).toBeVisible();
      const browse = page
        .getByRole("link", { name: "Browse playgrounds", exact: true })
        .first();
      const create = page.getByRole("link", {
        name: "Create a playground",
        exact: true,
      });
      await expect(browse).toHaveAttribute("href", "/browse");
      await expect(create).toHaveAttribute("href", "/playgrounds/new");
      await expect(
        page.getByRole("heading", { name: "Readers", exact: true }),
      ).toBeVisible();
      await expect(
        page.getByRole("heading", { name: "Creators", exact: true }),
      ).toBeVisible();
      await expect(
        page
          .getByRole("region", { name: "Example playground preview" })
          .getByText("Total: $25", { exact: true }),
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

      if (width >= 1024) {
        expect(illustration!.x).toBeGreaterThanOrEqual(intro!.x + intro!.width);
        expect(Math.abs(illustration!.y - intro!.y)).toBeLessThan(1);
      } else {
        expect(illustration!.y).toBeGreaterThanOrEqual(
          intro!.y + intro!.height,
        );
      }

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
