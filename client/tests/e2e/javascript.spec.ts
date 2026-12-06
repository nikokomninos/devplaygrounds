import { randomUUID } from "node:crypto";
import { test, expect, django } from "./fixtures";

// Exercise the public JavaScript editor and real worker without an author session.
for (const { width, theme } of [
  { width: 390, theme: "dark" },
  { width: 1280, theme: "light" },
]) {
  test(`public JavaScript presentation and execution at ${width}px in ${theme}`, async ({
    page,
    publicUsername,
  }) => {
    test.skip(
      process.env.EXECUTION_INTEGRATION !== "1",
      "Requires the Linux worker.",
    );
    await page.setViewportSize({ width, height: 850 });
    await page.addInitScript(
      (theme) => localStorage.setItem("theme", theme),
      theme,
    );
    const browserErrors: string[] = [];
    page.on("pageerror", (error) => browserErrors.push(error.message));
    const id = randomUUID();
    await django(
      `from api.models import Playground, User; from django.utils import timezone; Playground.objects.create(id='${id}', author=User.objects.get(username='${publicUsername}'), title='JavaScript browser example', description='Interactive JavaScript example', language='javascript', markdown='# JavaScript example', source='import {createInterface} from "node:readline/promises"; const rl=createInterface({input:process.stdin,output:process.stdout}); console.log(await rl.question("Name? ")); rl.close();', status='PUBLISHED', published_at=timezone.now())`,
    );
    await page.goto("/browse?language=javascript");
    const card = page
      .locator("article")
      .filter({ hasText: "JavaScript browser example" });
    await expect(card).toBeVisible();
    await expect(card.locator(".hljs-keyword").first()).toBeVisible();
    await card.screenshot({
      path: `/tmp/devplaygrounds-javascript-card-${theme}.png`,
    });
    await page.goto(`/playgrounds/${id}`);
    await expect(
      page
        .getByRole("region", { name: "Source code and arguments", exact: true })
        .getByText("main.mjs · JavaScript (Node.js 26)", { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("textbox", { name: "JavaScript source code" }),
    ).toBeAttached();
    const source = page.getByRole("region", {
      name: "Source code and arguments",
      exact: true,
    });
    const editor = source.getByRole("textbox", {
      name: "JavaScript source code",
      exact: true,
    });
    await expect(source.locator(".monaco-editor")).toBeVisible();
    const original = await source.locator(".view-lines").innerText();
    await editor.focus();
    await page.keyboard.press("ControlOrMeta+End");
    await page.keyboard.insertText("\nconsole.");
    await page.keyboard.press("Control+Space");
    await expect(source.locator(".suggest-widget.visible")).toBeVisible();
    await page.keyboard.press("Escape");
    await page.keyboard.press("ControlOrMeta+z");
    await expect(source.locator(".view-lines")).toHaveText(original);

    await page.getByRole("button", { name: "Run", exact: true }).click();
    await expect(
      page
        .getByRole("region", { name: "Execution", exact: true })
        .getByLabel("Execution terminal"),
    ).toContainText("Name?");
    const terminal = page.getByRole("textbox", { name: "Terminal input" });
    await terminal.pressSequentially("Grace");
    await terminal.press("Enter");
    await expect(
      page
        .getByRole("region", { name: "Execution", exact: true })
        .getByLabel("Execution terminal"),
    ).toContainText("Grace");
    await expect(
      page.getByRole("region", { name: "Execution", exact: true }),
    ).toContainText("Finished successfully.");
    expect(browserErrors).toEqual([]);
  });
}

test.describe("JavaScript author workflow", () => {
  test.skip(
    !process.env.PLAYWRIGHT_AUTH_STATE,
    "Requires a disposable author session.",
  );
  test.use({ storageState: process.env.PLAYWRIGHT_AUTH_STATE });
  test("create, save, reopen, publish and run", async ({ page }) => {
    test.skip(
      process.env.EXECUTION_INTEGRATION !== "1",
      "Requires the Linux worker.",
    );
    const browserErrors: string[] = [];
    page.on("pageerror", (error) => browserErrors.push(error.message));
    let id: string | undefined;
    try {
      await page.goto("/playgrounds/new");
      const dialog = page.getByRole("dialog", { name: "Playground settings" });
      await dialog
        .getByLabel("Title", { exact: true })
        .fill("JavaScript browser draft");
      await dialog
        .getByLabel("Description", { exact: true })
        .fill("JavaScript round trip");
      await dialog.getByRole("combobox", { name: "Language" }).click();
      await page
        .getByRole("option", { name: "JavaScript", exact: true })
        .click();
      await dialog.getByRole("button", { name: "Apply", exact: true }).click();
      await expect(
        page
          .getByRole("region", {
            name: "Source code and arguments",
            exact: true,
          })
          .getByText("main.mjs · JavaScript (Node.js 26)", { exact: true }),
      ).toBeVisible();
      await expect(page.locator(".view-lines")).toContainText(
        'console.log("Hello, world!");',
      );
      await page.getByRole("button", { name: "Save", exact: true }).click();
      await expect(page).toHaveURL(/\/playgrounds\/[^/]+\/edit$/);
      id = page.url().split("/").at(-2);
      await page.reload();
      await expect(
        page
          .getByRole("region", {
            name: "Source code and arguments",
            exact: true,
          })
          .getByText("main.mjs · JavaScript (Node.js 26)", { exact: true }),
      ).toBeVisible();
      await page.getByRole("button", { name: "Run", exact: true }).click();
      await expect(
        page.getByRole("region", { name: "Execution", exact: true }),
      ).toContainText("Finished successfully.");
      await page.getByRole("button", { name: "Publish", exact: true }).click();
      await page
        .getByRole("alertdialog")
        .getByRole("button", { name: "Publish playground", exact: true })
        .click();
      await expect(
        page.getByRole("button", { name: "Unpublish", exact: true }),
      ).toBeVisible();
      await page.goto(`/playgrounds/${id}`);
      await expect(
        page
          .getByRole("region", {
            name: "Source code and arguments",
            exact: true,
          })
          .getByText("main.mjs · JavaScript (Node.js 26)", { exact: true }),
      ).toBeVisible();
      expect(browserErrors).toEqual([]);
    } finally {
      if (id)
        await django(
          `from api.models import Playground; Playground.objects.filter(id='${id}').delete()`,
        );
    }
  });
});
