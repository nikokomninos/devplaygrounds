import { test, expect } from "@playwright/test";

test.use({
  browserName: "firefox",
  storageState: process.env.PLAYWRIGHT_AUTH_STATE,
});
test.skip(
  !process.env.PLAYWRIGHT_AUTH_STATE,
  "Provide a disposable development session.",
);
test.beforeEach(async ({ page }, info) => {
  await page.addInitScript(
    (theme) => localStorage.setItem("theme", theme),
    info.project.use.colorScheme ?? "light",
  );
});

test("Arguments dialog preserves pending input and restores focus", async ({
  page,
}) => {
  await page.goto("/playgrounds/new");
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  const trigger = page.getByRole("button", { name: "Arguments", exact: true });

  for (const close of ["Done", "Escape", "Close arguments", "outside"]) {
    await trigger.click();
    const dialog = page.getByRole("dialog", { name: "Arguments", exact: true });
    const input = dialog.getByRole("textbox", { name: "Add argument" });
    await expect(dialog).toBeVisible();
    if (close !== "Done") await expect(input).toHaveValue("preserved entry");
    await input.fill("preserved entry");

    if (close === "Escape") await page.keyboard.press("Escape");
    else if (close === "outside") await page.mouse.click(5, 5);
    else await dialog.getByRole("button", { name: close, exact: true }).click();

    await expect(dialog).toHaveCount(0);
    await expect(trigger).toBeFocused();
    await expect(trigger).toHaveText("Arguments (1)");
  }

  await trigger.click();
  await expect(page.getByRole("textbox", { name: "Add argument" })).toHaveValue(
    "preserved entry",
  );
});
