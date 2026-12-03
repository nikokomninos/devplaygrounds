import { test, expect, django } from "./fixtures";

test.beforeEach(async ({ page }, testInfo) => {
  await page.addInitScript(
    (theme) => localStorage.setItem("theme", theme),
    testInfo.project.use.colorScheme ?? "light",
  );
});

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

  if (page.viewportSize()!.width < 768) {
    expect(heading!.y).toBeGreaterThanOrEqual(avatar!.y + avatar!.height + 16);
    expect(heading!.x).toBe(avatar!.x);
  } else {
    expect(avatar!.x).toBeLessThan(heading!.x);
  }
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

test("long profile metadata wraps without horizontal overflow", async ({
  page,
  publicUsername,
}) => {
  const name = "LongDisplayName".repeat(5);
  const bio = "LongBiography".repeat(30) + "\nSecond line";

  await django(
    `from api.models import User; User.objects.filter(username='${publicUsername}').update(display_name='${name}', bio=${JSON.stringify(bio)})`,
  );
  await page.goto(`/users/${publicUsername}`);
  await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();

  const fits = await page.evaluate(
    () => document.documentElement.scrollWidth <= window.innerWidth,
  );

  expect(fits).toBe(true);
  await expect(page.getByText(bio, { exact: true })).toHaveCSS(
    "font-size",
    "14px",
  );
});

test("profiles without optional metadata show the username fallback", async ({
  page,
  publicUsername,
}) => {
  await django(
    `from api.models import User; User.objects.filter(username='${publicUsername}').update(display_name='', bio='')`,
  );
  await page.goto(`/users/${publicUsername}`);
  await expect(
    page.getByRole("heading", { name: publicUsername, exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText(`@${publicUsername}`, { exact: true }),
  ).toHaveCount(0);
});
