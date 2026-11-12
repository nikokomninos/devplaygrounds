import { test, expect } from "@playwright/test";

test.describe("authenticated profile flow", () => {
  test.skip(
    !process.env.PLAYWRIGHT_AUTH_STATE,
    "Provide a saved session for an onboarded disposable Clerk test account.",
  );

  test.use({ storageState: process.env.PLAYWRIGHT_AUTH_STATE });

  test("completed users are redirected from onboarding to their dashboard", async ({
    page,
  }) => {
    await page.goto("/onboarding");
    await expect(page).toHaveURL(/\/dashboard$/);
  });

  test("save, reopen, and save again without a stuck form", async ({
    page,
  }) => {
    await page.goto("/settings/profile");
    const bio = page.getByLabel("Bio", { exact: true });
    const original = await bio.inputValue();

    try {
      await bio.fill("Playwright profile regression check");
      await page.getByRole("button", { name: "Save changes" }).click();
      await expect(page).toHaveURL(/\/users\//);
      await expect(
        page.getByText("Playwright profile regression check", { exact: true }),
      ).toBeVisible();

      await page.getByRole("link", { name: "Edit profile" }).click();
      await expect(
        page.getByRole("button", { name: "Save changes" }),
      ).toBeEnabled();

      await bio.fill(original);
      await page.getByRole("button", { name: "Save changes" }).click();
      await expect(page).toHaveURL(/\/users\//);
    } finally {
      await page.request.patch("/api/me", { data: { bio: original } });
    }
  });
});
