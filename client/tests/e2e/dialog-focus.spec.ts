import { expect, test } from "@playwright/test";

test.use({
  browserName: "firefox",
  storageState: process.env.PLAYWRIGHT_AUTH_STATE,
});
test.skip(!process.env.PLAYWRIGHT_AUTH_STATE, "Provide a development session.");

test("clicking playground settings padding does not outline the dialog", async ({
  page,
}) => {
  await page.goto("/playgrounds/new");
  const dialog = page.getByRole("dialog", { name: "Playground settings" });
  await dialog.click({ position: { x: 10, y: 10 } });

  await expect(dialog).toBeFocused();
  await expect(dialog).toHaveCSS("outline-width", "0px");

  await page.keyboard.press("Tab");
  await expect(dialog).not.toBeFocused();
  expect(
    await dialog.evaluate((element) =>
      element.contains(document.activeElement),
    ),
  ).toBe(true);
});
