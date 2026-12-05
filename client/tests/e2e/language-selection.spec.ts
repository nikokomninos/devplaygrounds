import { test, expect } from "@playwright/test";

test.describe("language creation", () => {
  test.skip(
    !process.env.PLAYWRIGHT_AUTH_STATE,
    "Requires a disposable signed-in session.",
  );
  test.use({ storageState: process.env.PLAYWRIGHT_AUTH_STATE });

  for (const width of [390, 1280]) {
    for (const theme of ["light", "dark"]) {
      test(`explicit creation choice at ${width}px in ${theme}`, async ({
        page,
      }) => {
        await page.setViewportSize({ width, height: 850 });
        await page.addInitScript(
          (theme) => localStorage.setItem("theme", theme),
          theme,
        );
        await page.goto("/playgrounds/new");
        const dialog = page.getByRole("dialog", {
          name: "Playground settings",
        });
        const select = dialog.getByRole("combobox", { name: "Language" });
        await expect(select).toBeEnabled();
        await expect(select).toContainText("Choose a language");
        await dialog
          .getByRole("button", { name: "Apply", exact: true })
          .click();
        await expect(
          dialog.getByText("Choose a supported language."),
        ).toBeVisible();
        await select.click();
        await page.getByRole("option", { name: "C++", exact: true }).click();
        await dialog
          .getByRole("button", { name: "Apply", exact: true })
          .click();
        await expect(dialog).toHaveCount(0);
        await expect(
          page.getByText("main.cpp · C++23", { exact: true }),
        ).toBeVisible();
        await expect(page.locator(".view-lines")).toContainText("return 0;");
        await page
          .getByRole("button", { name: "Settings", exact: true })
          .click();
        await page.getByRole("button", { name: "Cancel", exact: true }).click();
        await expect(page.locator(".view-lines")).toContainText("return 0;");
      });
    }
  }

  test("initial dismissal returns to Dashboard and language errors preserve fields", async ({
    page,
  }) => {
    let failed = true;
    await page.route("**/api/languages", async (route) => {
      if (failed) await route.fulfill({ status: 503, json: {} });
      else await route.continue();
    });
    await page.goto("/playgrounds/new");
    const dialog = page.getByRole("dialog", { name: "Playground settings" });
    await dialog.getByLabel("Title", { exact: true }).fill("Keep this title");
    await expect(dialog.getByText("Unable to load languages.")).toBeVisible();
    failed = false;
    await dialog.getByRole("button", { name: "Retry languages" }).click();
    await expect(
      dialog.getByRole("combobox", { name: "Language" }),
    ).toBeEnabled();
    await expect(dialog.getByLabel("Title", { exact: true })).toHaveValue(
      "Keep this title",
    );
    await page.keyboard.press("Escape");
    await expect(page).toHaveURL(/\/dashboard$/);
  });

  test("first save locks language in settings", async ({ page }) => {
    const { django } = await import("./fixtures");
    await page.goto("/playgrounds/new");
    const dialog = page.getByRole("dialog", { name: "Playground settings" });
    const select = dialog.getByRole("combobox", { name: "Language" });
    await expect(select).toBeEnabled();
    await select.click();
    await page.getByRole("option", { name: "C++", exact: true }).click();
    await dialog.getByRole("button", { name: "Apply", exact: true }).click();
    const savedResponse = page.waitForResponse(
      (response) =>
        response.request().method() === "POST" &&
        response.url().endsWith("/api/playgrounds"),
    );
    await page.getByRole("button", { name: "Save", exact: true }).click();
    const response = await savedResponse;
    expect(response.status()).toBe(201);
    const saved = await response.json();
    expect(saved.id).toMatch(/^[0-9a-f-]{36}$/);
    try {
      await page.getByRole("button", { name: "Settings", exact: true }).click();
      await expect(
        dialog.getByRole("combobox", { name: "Language" }),
      ).toHaveCount(0);
      await expect(
        dialog.getByText(
          "Language cannot be changed after saving. Create a new playground to use another language.",
        ),
      ).toBeVisible();
      await expect(dialog.getByText("C++23", { exact: true })).toBeVisible();
    } finally {
      await django(
        `from api.models import Playground; Playground.objects.filter(id='${saved.id}').delete()`,
      );
    }
  });

  test("edited source replacement is confirmed atomically", async ({
    page,
  }) => {
    await page.route("**/api/languages", async (route) => {
      const response = await route.fetch();
      const languages = await response.json();
      await route.fulfill({
        json: [
          ...languages,
          {
            ...languages[0],
            key: "python",
            name: "Python",
            label: "Python test runtime",
            editor_language: "python",
            filename: "main.py",
            starter: "print(1)",
          },
        ],
      });
    });
    await page.goto("/playgrounds/new");
    const settings = page.getByRole("dialog", { name: "Playground settings" });
    const select = settings.getByRole("combobox", { name: "Language" });
    await expect(select).toBeEnabled();
    await select.click();
    await page.getByRole("option", { name: "C++", exact: true }).click();
    await settings.getByRole("button", { name: "Apply", exact: true }).click();
    const source = page.getByRole("textbox", {
      name: "C++ source code",
      exact: true,
    });
    await expect(page.locator(".view-lines")).toContainText("return 0;");
    await source.focus();
    await page.keyboard.press("ControlOrMeta+A");
    await page.keyboard.insertText("// keep author source");
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await settings.getByRole("combobox", { name: "Language" }).click();
    await page.getByRole("option", { name: "Python", exact: true }).click();
    await settings.getByRole("button", { name: "Apply", exact: true }).click();
    const confirmation = page.getByRole("alertdialog", {
      name: "Change language and replace source?",
    });
    await confirmation
      .getByRole("button", { name: "Cancel", exact: true })
      .click();
    await expect(settings).toBeVisible();
    await expect(page.locator(".view-lines")).toContainText(
      "// keep author source",
    );
    await settings.getByRole("button", { name: "Apply", exact: true }).click();
    await confirmation
      .getByRole("button", { name: "Change language", exact: true })
      .click();
    await expect(settings).toHaveCount(0);
    await expect(
      page.getByText("main.py · Python test runtime", { exact: true }),
    ).toBeVisible();
    await expect(page.locator(".view-lines")).toContainText("print(1)");
  });
});

test("mixed unsupported language filters retain valid selections and other URL state", async ({
  page,
}) => {
  await page.goto(
    "/browse?language=cpp&language=unsupported&tags=algorithms&sort=updated&page=2",
  );
  await expect(
    page.getByText("Some selected language filters are unavailable."),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Remove language filter", exact: true })
    .click();
  await expect(page).not.toHaveURL(/unsupported/);
  const url = new URL(page.url());
  expect(url.searchParams.getAll("language")).toEqual(["cpp"]);
  expect(url.searchParams.get("tags")).toBe("algorithms");
  expect(url.searchParams.get("sort")).toBe("updated");
  expect(url.searchParams.has("page")).toBe(false);
});

for (const width of [390, 1280]) {
  test(`multi-language filters preserve OR selections at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 850 });
    await page.route("**/api/languages", async (route) => {
      const response = await route.fetch();
      const languages = await response.json();
      await route.fulfill({
        json: [
          ...languages,
          {
            ...languages[0],
            key: "python",
            name: "Python",
            label: "Python test runtime",
            filename: "main.py",
            editor_language: "python",
            starter: "print(1)",
          },
        ],
      });
    });
    await page.route("**/api/discovery?**", (route) =>
      route.fulfill({
        json: {
          playgrounds: { items: [], page: 0, size: 10, totalElements: 0 },
          users: { items: [], page: 0, size: 10, totalElements: 0 },
        },
      }),
    );
    await page.goto("/browse?sort=updated&page=2");
    const mobile = width < 768;
    if (mobile)
      await page.getByRole("button", { name: "Filters", exact: true }).click();
    const filters = mobile
      ? page.getByRole("dialog", { name: "Filters", exact: true })
      : page.getByRole("complementary", { name: "Discovery filters" });
    const original = page.url();
    await filters.getByRole("checkbox", { name: "C++", exact: true }).click();
    await expect(
      filters.getByRole("checkbox", { name: "C++", exact: true }),
    ).toBeChecked();
    await filters
      .getByRole("checkbox", { name: "Python", exact: true })
      .click();
    await expect(
      filters.getByRole("checkbox", { name: "Python", exact: true }),
    ).toBeChecked();
    if (mobile) {
      await expect(page).toHaveURL(original);
      await filters.getByRole("button", { name: "Apply filters" }).click();
    }
    await expect
      .poll(() => new URL(page.url()).searchParams.getAll("language"))
      .toEqual(["cpp", "python"]);
    expect(new URL(page.url()).searchParams.get("sort")).toBe("updated");
    expect(new URL(page.url()).searchParams.has("page")).toBe(false);
    await page
      .getByRole("button", { name: "Remove Python filter", exact: true })
      .click();
    await expect
      .poll(() => new URL(page.url()).searchParams.getAll("language"))
      .toEqual(["cpp"]);
  });
}
