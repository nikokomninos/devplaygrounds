import { test, expect, type Locator } from "@playwright/test";
import { django } from "./fixtures";

async function expectHeight(control: Locator, height: number) {
  await expect(control).toBeVisible();
  await expect
    .poll(async () => (await control.boundingBox())!.height)
    .toBe(height);
}

for (const hasTouch of [true, false]) {
  for (const theme of ["light", "dark"]) {
    test.describe(`${hasTouch ? "coarse" : "fine"} pointer, ${theme}`, () => {
      test.use({
        reducedMotion: "reduce",
        hasTouch,
        viewport: { width: 390, height: 844 },
      });
      test.beforeEach(async ({ page }) => {
        await page.addInitScript(
          (value) => localStorage.setItem("theme", value),
          theme,
        );
      });

      test("shared sizing follows pointer capability across narrow and wide layouts", async ({
        page,
      }) => {
        await page.goto("/browse");

        expect(
          await page.evaluate(() => matchMedia("(pointer: coarse)").matches),
        ).toBe(hasTouch);
        await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
        const filters = page.getByRole("button", {
          name: "Filters",
          exact: true,
        });
        await expectHeight(filters, hasTouch ? 32 : 24);
        await expectHeight(
          page.getByRole("combobox", { name: "Sort playgrounds" }),
          32,
        );
        await filters.click();
        const dialog = page.getByRole("dialog", {
          name: "Filters",
          exact: true,
        });
        const input = dialog.getByRole("textbox", { name: "Search tags" });
        await expectHeight(input, hasTouch ? 32 : 24);
        await expectHeight(
          dialog.getByRole("button", { name: "Close Filters" }),
          hasTouch ? 32 : 28,
        );
        await input.focus();
        await page.keyboard.press("Tab");
        await expect(dialog.locator(":focus")).toBeVisible();
        await page.keyboard.press("Escape");
        await expectHeight(
          page.getByRole("button", { name: "Open search" }),
          44,
        );
        await page.getByRole("button", { name: "Open search" }).click();
        await expectHeight(
          page.getByRole("button", { name: "Back from search" }),
          44,
        );
        await page.keyboard.press("Escape");
        await page.setViewportSize({ width: 1280, height: 800 });
        await expectHeight(
          page.getByRole("button", { name: "Next", exact: true }),
          hasTouch ? 32 : 24,
        );
        await expectHeight(
          page.getByRole("combobox", { name: "Sort playgrounds" }),
          32,
        );
        const themeButton = page.getByRole("button", { name: "Choose theme" });
        await expectHeight(themeButton, hasTouch ? 32 : 24);
        await themeButton.click();

        await expectHeight(
          page.getByRole("menuitem", { name: "Light", exact: true }),
          hasTouch ? 32 : 28,
        );
        await page.keyboard.press("Escape");
        await page.setViewportSize({ width: 390, height: 480 });
        await page.goto("/search?q=concept");
        await page
          .getByRole("button", { name: "Filters", exact: true })
          .click();
        const searchInput = page.getByRole("textbox", { name: "Search tags" });
        await expectHeight(searchInput, hasTouch ? 32 : 24);
        await searchInput.fill("cpp");
        await expect(searchInput).toBeFocused();
      });

      test("editor controls retain compact sizes and intentional exceptions", async ({
        page,
      }) => {
        test.skip(
          !process.env.PLAYWRIGHT_AUTH_STATE,
          "Provide the disposable development session.",
        );
        await page.goto("/dashboard");
        const fixtureTitle = `Touch sizing ${crypto.randomUUID()}`;
        const response = await page.request.post("/api/playgrounds", {
          data: {
            request_id: crypto.randomUUID(),
            title: fixtureTitle,
            description: "Disposable sizing fixture.",
            markdown: "# Documentation",
            source: "int main() {}",
            arguments: "one",
            tags: ["sizing"],
            language: "cpp",
          },
        });

        expect(response.status()).toBe(201);

        const saved = await response.json();

        try {
          await page.reload();
          const card = page
            .getByRole("article")
            .filter({ hasText: fixtureTitle });
          const actions = card.getByRole("button", {
            name: "Playground actions",
          });

          await expectHeight(actions, hasTouch ? 32 : 24);
          await actions.click();

          await expectHeight(
            page.getByRole("menuitem", { name: "Edit", exact: true }),
            hasTouch ? 32 : 28,
          );
          await page.keyboard.press("Escape");

          await page.goto(`/playgrounds/${saved.id}/edit`);
          await expectHeight(
            page.getByRole("button", { name: "Save", exact: true }),
            hasTouch ? 32 : 24,
          );
          await expectHeight(
            page.getByRole("tab", { name: "Write", exact: true }),
            hasTouch ? 32 : 24,
          );
          await expectHeight(
            page.getByRole("tablist", { name: "Documentation mode" }),
            hasTouch ? 36 : 28,
          );
          await expectHeight(
            page
              .getByRole("region", {
                name: "Source code and arguments",
                exact: true,
              })
              .locator(":scope > div")
              .first(),
            36,
          );
          await expectHeight(
            page.getByRole("button", { name: "Terminal", exact: true }),
            32,
          );
          await page
            .getByRole("button", { name: "Arguments", exact: true })
            .click();
          await expectHeight(
            page.getByRole("button", { name: "Arguments", exact: true }),
            hasTouch ? 32 : 28,
          );
          const removeArgument = page.getByRole("button", {
            name: "Remove argument 1: one",
          });

          await expectHeight(removeArgument, hasTouch ? 32 : 24);
          expect((await removeArgument.boundingBox())!.width).toBe(
            hasTouch ? 32 : 16,
          );
          await expectHeight(
            page.getByRole("textbox", { name: "Add argument" }),
            hasTouch ? 32 : 24,
          );
          await page
            .getByRole("button", { name: "Settings", exact: true })
            .click();
          const settings = page.getByRole("dialog", {
            name: "Playground settings",
            exact: true,
          });
          await expectHeight(
            settings.getByRole("textbox", { name: "Title", exact: true }),
            hasTouch ? 32 : 24,
          );
          const removeTag = settings.getByRole("button", {
            name: "Remove tag sizing",
          });

          await expectHeight(removeTag, hasTouch ? 32 : 24);
          expect((await removeTag.boundingBox())!.width).toBe(
            hasTouch ? 32 : 16,
          );
          await settings
            .getByRole("button", { name: "Preview title", exact: true })
            .click();
          await expectHeight(
            settings.getByRole("region", {
              name: "title preview",
              exact: true,
            }),
            32,
          );
          await page.keyboard.press("Escape");
          await page
            .getByRole("button", { name: "Editor settings", exact: true })
            .click();
          await expectHeight(
            page.getByRole("combobox", { name: "Font size", exact: true }),
            32,
          );
          await expectHeight(
            page.getByRole("button", { name: "Close Editor settings" }),
            hasTouch ? 32 : 28,
          );

          for (const toggle of await page.getByRole("switch").all()) {
            await expectHeight(toggle.locator(".."), 44);
          }

          await page.keyboard.press("Escape");
          await page.setViewportSize({ width: 1280, height: 800 });
          await expectHeight(
            page.getByRole("button", { name: "Save", exact: true }),
            hasTouch ? 32 : 24,
          );
        } finally {
          await django(
            `from api.models import Playground; Playground.objects.filter(id='${saved.id}', title='${fixtureTitle}').delete()`,
          );
        }
      });
    });
  }
}

test.use({ storageState: process.env.PLAYWRIGHT_AUTH_STATE });
