import { randomUUID } from "node:crypto";
import { test, expect, django } from "./fixtures";

// Exercise the public Python editor and real worker without an author session.
test("public Python presentation and interactive execution", async ({
  page,
  publicUsername,
}) => {
  test.skip(
    process.env.EXECUTION_INTEGRATION !== "1",
    "Requires the Linux worker.",
  );
  const id = randomUUID();
  await django(
    `from api.models import Playground, User; from django.utils import timezone; Playground.objects.create(id='${id}', author=User.objects.get(username='${publicUsername}'), title='Python browser example', description='Interactive Python example', language='python', markdown='# Python example', source='print(input("Name? "))\\n', status='PUBLISHED', published_at=timezone.now())`,
  );
  await page.goto(`/playgrounds/${id}`);
  await expect(
    page.getByText("main.py · Python 3.14", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("textbox", { name: "Python source code" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await expect(page.getByLabel("Execution terminal")).toContainText("Name?");
  const terminal = page.getByRole("textbox", { name: "Terminal input" });
  await terminal.pressSequentially("Grace");
  await terminal.press("Enter");
  await expect(page.getByLabel("Execution terminal")).toContainText("Grace");
  await expect(
    page.getByRole("region", { name: "Execution", exact: true }),
  ).toContainText("Finished successfully.");
});

test.describe("Python author workflow", () => {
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
    let id: string | undefined;
    try {
      await page.goto("/playgrounds/new");
      const dialog = page.getByRole("dialog", { name: "Playground settings" });
      await dialog
        .getByLabel("Title", { exact: true })
        .fill("Python browser draft");
      await dialog
        .getByLabel("Description", { exact: true })
        .fill("Python round trip");
      await dialog.getByRole("combobox", { name: "Language" }).click();
      await page.getByRole("option", { name: "Python", exact: true }).click();
      await dialog.getByRole("button", { name: "Apply", exact: true }).click();
      await expect(
        page.getByText("main.py · Python 3.14", { exact: true }),
      ).toBeVisible();
      await expect(page.locator(".view-lines")).toContainText(
        'print("Hello, world!")',
      );
      await page.getByRole("button", { name: "Save", exact: true }).click();
      await expect(page).toHaveURL(/\/playgrounds\/[^/]+\/edit$/);
      id = page.url().split("/").at(-2);
      await page.reload();
      await expect(
        page.getByText("main.py · Python 3.14", { exact: true }),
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
        page.getByText("main.py · Python 3.14", { exact: true }),
      ).toBeVisible();
    } finally {
      if (id)
        await django(
          `from api.models import Playground; Playground.objects.filter(id='${id}').delete()`,
        );
    }
  });
});
