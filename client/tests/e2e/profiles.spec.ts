import { test, expect } from "./fixtures";

test("public profiles show escaped content in order and hide owner actions", async ({
  page,
  publicUsername,
}) => {
  await page.goto(`/users/${publicUsername}`);
  await expect(
    page.getByRole("heading", { name: "Browser Test", exact: true }),
  ).toBeVisible();

  await expect(
    page.getByText(`@${publicUsername}`, { exact: true }),
  ).toBeVisible();

  await expect(
    page.getByText("Hello <script>world</script>", { exact: true }),
  ).toBeVisible();

  await expect(page.getByRole("link", { name: "Edit profile" })).toHaveCount(0);
  const avatar = await page
    .getByRole("img", { name: `${publicUsername}'s avatar` })
    .boundingBox();

  const heading = await page
    .getByRole("heading", { name: "Browser Test", exact: true })
    .boundingBox();

  const bio = await page
    .getByText("Hello <script>world</script>", { exact: true })
    .boundingBox();

  const playgrounds = await page
    .getByRole("heading", { name: "Playgrounds", exact: true })
    .boundingBox();

  expect(avatar!.x).toBeLessThan(heading!.x);
  expect(heading!.y).toBeLessThan(bio!.y);
  expect(bio!.y).toBeLessThan(playgrounds!.y);
});

test("missing profiles render the not-found page", async ({ page }) => {
  await page.goto("/users/e2e_missing_profile");
  await expect(page.getByText("Page not found", { exact: true })).toBeVisible();
});

test("signed-out users are redirected away from protected pages", async ({
  page,
}) => {
  await page.goto("/settings/profile");
  await expect(page).toHaveURL(/\/sign-in\?redirect_url=%2Fsettings%2Fprofile/);
});
