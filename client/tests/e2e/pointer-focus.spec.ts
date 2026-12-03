import { test, expect } from "@playwright/test";

test.use({ storageState: process.env.PLAYWRIGHT_AUTH_STATE });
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
test("Write tab pointer focus does not leave keyboard indicator", async ({
  page,
}) => {
  await page.goto("/playgrounds/new");
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  const write = page.getByRole("tab", { name: "Write", exact: true });
  const preview = page.getByRole("tab", { name: "Preview", exact: true });
  await write.click();
  await page
    .getByRole("textbox", { name: "Markdown documentation" })
    .fill("Pointer focus reproduction");
  await preview.click();
  await preview.press("ArrowLeft");
  await write.click();
  await page.waitForTimeout(200);

  // Chromium can retain :focus-visible after clicking the already-focused tab.
  const shadow = await write.evaluate((el) => getComputedStyle(el).boxShadow);
  expect(shadow).not.toContain("4px");
  await expect(write).toBeFocused();
  await write.press("ArrowRight");
  await expect(preview).toBeFocused();
  await expect(preview).toHaveAttribute("aria-selected", "true");
  await page.waitForTimeout(200);
  expect(
    await preview.evaluate((el) => getComputedStyle(el).boxShadow),
  ).toContain("4px");
  await write.click();
  const documentation = page.getByRole("textbox", {
    name: "Markdown documentation",
  });
  await documentation.click();
  await documentation.press("Shift+Tab");
  await page.keyboard.press("Shift+Tab");
  await expect(write).toBeFocused();
  await page.waitForTimeout(200);
  expect(
    await write.evaluate((el) => getComputedStyle(el).boxShadow),
  ).toContain("4px");
});
