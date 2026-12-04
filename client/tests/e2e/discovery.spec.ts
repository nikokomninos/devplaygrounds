import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { promisify } from "node:util";
import { test as base, expect } from "@playwright/test";

const exec = promisify(execFile);
const cwd = resolve(__dirname, "../../..");

async function django(code: string) {
  await exec(
    "docker",
    [
      "compose",
      "-f",
      "docker-compose.dev.yml",
      "exec",
      "-T",
      "backend",
      "python",
      "manage.py",
      "shell",
      "-c",
      code,
    ],
    { cwd },
  );
}

interface DiscoveryFixture {
  token: string;
  author: string;
  newcomer: string;
  firstTag: string;
  secondTag: string;
}

// Keep every seeded record disposable and distinct from developer data.
const test = base.extend<{ discovery: DiscoveryFixture }>({
  discovery: async ({}, provide) => {
    const token = `find${randomUUID().replaceAll("-", "").slice(0, 10)}`;
    const author = `${token}_author`;
    const newcomer = `${token}_new`;
    const firstTag = `${token}_first`;
    const secondTag = `${token}_second`;

    await django(`
from api.models import User, Playground, Tag
from django.utils import timezone
u = User.objects.create(clerk_user_id='${author}', username='${author}', display_name='Discovery Author', bio='Public author bio')
User.objects.create(clerk_user_id='${newcomer}', username='${newcomer}', display_name='New Discovery Person', bio='No publications yet')
a = Tag.objects.create(name='${firstTag}')
b = Tag.objects.create(name='${secondTag}')
p = Playground.objects.create(author=u, title='${token} Binary example', description='Tree traversal example', source='// std::vector <script>example</script> 100% left_right', markdown='Useful documentation', status='PUBLISHED', published_at=timezone.now())
p.tags.set([a, b])
p = Playground.objects.create(author=u, title='${token} Binary only', description='An unrelated example', source='// 1000 leftXright', markdown='Documentation', status='PUBLISHED', published_at=timezone.now())
p.tags.set([a])
Playground.objects.create(author=u, title='${token} Private secret', description='Tree secret', source='// private', markdown='Private documentation')
for i in range(11):
    Playground.objects.create(author=u, title=f'${token} Page {i:02}', description='Pagination example', source='int main() {}', markdown='Documentation', status='PUBLISHED', published_at=timezone.now())
`);

    try {
      await provide({ token, author, newcomer, firstTag, secondTag });
    } finally {
      await django(
        `from api.models import User, Tag; User.objects.filter(username__in=['${author}', '${newcomer}']).delete(); Tag.objects.filter(name__in=['${firstTag}', '${secondTag}']).delete()`,
      );
    }
  },
});

test("anonymous search finds all query words across fields and hides drafts", async ({
  page,
  discovery,
}) => {
  await page.goto(`/search?q=${discovery.token}+binary+tree`);

  await expect(
    page.getByRole("heading", {
      name: `${discovery.token} Binary example`,
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", {
      name: `${discovery.token} Binary only`,
      exact: true,
    }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("heading", {
      name: `${discovery.token} Private secret`,
      exact: true,
    }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Playground actions" }),
  ).toHaveCount(0);
});

test("navigation submits scopes and explains literal source matches safely", async ({
  page,
  discovery,
}) => {
  await page.goto("/browse");
  const search = page.getByRole("textbox", {
    name: "Search playgrounds and users",
  });
  const scope = page.getByRole("combobox", { name: "Search scope" });

  await search.fill(`${discovery.token} std::vector`);
  await search.press("Enter");
  await expect(page).toHaveURL(/\/search\?/);
  await expect(
    page.getByRole("heading", {
      name: `${discovery.token} Binary example`,
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByText("Found in source:", { exact: true }),
  ).toBeVisible();
  await expect(
    page.locator("mark").filter({ hasText: "std::vector" }),
  ).toBeVisible();
  await expect(page.locator("main script")).toHaveCount(0);

  for (const literal of ["100%", "left_right"]) {
    await search.fill(`${discovery.token} ${literal}`);
    await search.press("Enter");
    await expect(page).toHaveURL(
      (url) => url.searchParams.get("q") === `${discovery.token} ${literal}`,
    );
    await expect(
      page.getByRole("heading", {
        name: `${discovery.token} Binary example`,
        exact: true,
      }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", {
        name: `${discovery.token} Binary only`,
        exact: true,
      }),
    ).toHaveCount(0);
  }

  await search.fill(`${discovery.token} tree`);
  await scope.click();
  await page.getByRole("option", { name: "Title", exact: true }).click();
  await page.getByRole("button", { name: "Submit search" }).click();
  await expect(
    page.getByText("No playgrounds found.", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Users", exact: true }),
  ).toHaveCount(0);
  await expect(search).toHaveValue(`${discovery.token} tree`);

  await search.fill(discovery.secondTag);
  await scope.click();
  await page.getByRole("option", { name: "Tags", exact: true }).click();
  await search.press("Enter");
  await expect(
    page.getByRole("heading", {
      name: `${discovery.token} Binary example`,
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", {
      name: `${discovery.token} Binary only`,
      exact: true,
    }),
  ).toHaveCount(0);
});

test("desktop filters combine tags and survive Users scope and reload", async ({
  page,
  discovery,
}) => {
  await page.goto(`/search?q=${discovery.token}+binary`);
  await page.getByRole("checkbox", { name: "C++23", exact: true }).click();
  await expect(
    page.getByRole("checkbox", { name: "C++23", exact: true }),
  ).toBeChecked();
  await page
    .getByRole("textbox", { name: "Search tags" })
    .fill(discovery.token);
  await page
    .getByRole("checkbox", { name: discovery.firstTag, exact: true })
    .click();
  await expect(
    page.getByRole("checkbox", { name: discovery.firstTag, exact: true }),
  ).toBeChecked();
  await page
    .getByRole("checkbox", { name: discovery.secondTag, exact: true })
    .click();

  await expect(
    page.getByRole("heading", {
      name: `${discovery.token} Binary example`,
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", {
      name: `${discovery.token} Binary only`,
      exact: true,
    }),
  ).toHaveCount(0);
  expect(new URL(page.url()).searchParams.getAll("tags")).toEqual([
    discovery.firstTag,
    discovery.secondTag,
  ]);

  const search = page.getByRole("textbox", {
    name: "Search playgrounds and users",
  });
  await search.fill(discovery.token);
  await search.press("Enter");
  await page
    .getByRole("button", { name: "View all users", exact: true })
    .click();
  await expect(
    page.getByRole("complementary", { name: "Discovery filters" }),
  ).toHaveCount(0);
  const newcomer = page
    .getByRole("article")
    .filter({ hasText: `@${discovery.newcomer}` });
  await expect(newcomer).toContainText("0 published playgrounds");
  await expect(newcomer).toContainText("No publications yet");
  await expect(
    page.getByRole("navigation", { name: "Users pages" }),
  ).toContainText("2 results");

  await page.getByRole("combobox", { name: "Search scope" }).click();
  await page.getByRole("option", { name: "All", exact: true }).click();
  await search.press("Enter");
  await expect(
    page.getByRole("checkbox", { name: discovery.secondTag, exact: true }),
  ).toBeChecked();
  await expect(
    page.getByRole("heading", {
      name: `${discovery.token} Binary only`,
      exact: true,
    }),
  ).toHaveCount(0);
  await page.reload();
  await expect(
    page.getByRole("checkbox", { name: "C++23", exact: true }),
  ).toBeChecked();
  await expect(
    page.getByRole("checkbox", { name: discovery.firstTag, exact: true }),
  ).toBeChecked();
  await page
    .getByRole("button", {
      name: `Remove ${discovery.secondTag} filter`,
      exact: true,
    })
    .click();
  await expect(
    page.getByRole("heading", {
      name: `${discovery.token} Binary only`,
      exact: true,
    }),
  ).toBeVisible();
  await page.getByRole("combobox", { name: "Sort playgrounds" }).click();
  await page
    .getByRole("option", { name: "Recently Updated", exact: true })
    .click();
  await expect(
    page
      .getByRole("article")
      .filter({ hasText: `${discovery.token} Binary only` }),
  ).toContainText("Updated");
});

test("pagination and profile navigation preserve the search URL", async ({
  page,
  discovery,
}) => {
  await page.goto(`/search?q=${discovery.token}&scope=title&size=10`);
  const pages = page.getByRole("navigation", {
    name: "Playground pages",
    exact: true,
  });
  const results = page.getByRole("region", {
    name: "Playgrounds",
    exact: true,
  });

  await expect(pages).toContainText("13 results");
  await expect(results.getByRole("article")).toHaveCount(10);
  await pages.getByRole("button", { name: "Next", exact: true }).click();
  await expect(pages).toContainText("Page 2 of 2");
  await expect(results.getByRole("article")).toHaveCount(3);
  const searchUrl = page.url();
  await results
    .getByRole("link", { name: `@${discovery.author}`, exact: true })
    .first()
    .click();
  await expect(page).toHaveURL(new RegExp(`/users/${discovery.author}$`));
  await page.goBack();
  await expect(page).toHaveURL(searchUrl);
  await expect(pages).toContainText("Page 2 of 2");
  await pages.getByRole("combobox", { name: "Results per page" }).click();
  await page.getByRole("option", { name: "25", exact: true }).click();
  await expect(pages).toContainText("Page 1 of 1");
  await expect(results.getByRole("article")).toHaveCount(13);
  expect(new URL(page.url()).searchParams.has("page")).toBe(false);
});

test("mobile search and filters apply together without changing the URL early", async ({
  page,
  discovery,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/browse");
  await page.getByRole("button", { name: "Open search", exact: true }).click();
  const searchForm = page.getByRole("search", { name: "Public search" });
  await searchForm
    .getByRole("textbox", { name: "Search playgrounds and users" })
    .fill(`${discovery.token} binary`);
  await searchForm.getByRole("button", { name: "Submit search" }).click();
  await expect(
    page.getByRole("button", { name: "Back from search" }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("heading", {
      name: `${discovery.token} Binary only`,
      exact: true,
    }),
  ).toBeVisible();
  const originalUrl = page.url();

  await page.getByRole("button", { name: "Filters", exact: true }).click();
  const filters = page.getByRole("dialog", { name: "Filters", exact: true });
  await filters.getByRole("checkbox", { name: "C++23", exact: true }).check();
  await filters
    .getByRole("textbox", { name: "Search tags" })
    .fill(discovery.token);
  await filters
    .getByRole("checkbox", { name: discovery.firstTag, exact: true })
    .check();
  await filters
    .getByRole("checkbox", { name: discovery.secondTag, exact: true })
    .check();
  await expect(page).toHaveURL(originalUrl);
  await filters.getByRole("button", { name: "Apply filters" }).click();
  await expect(filters).toHaveCount(0);
  await expect(
    page.getByRole("heading", {
      name: `${discovery.token} Binary example`,
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", {
      name: `${discovery.token} Binary only`,
      exact: true,
    }),
  ).toHaveCount(0);
  expect(new URL(page.url()).searchParams.getAll("tags")).toEqual([
    discovery.firstTag,
    discovery.secondTag,
  ]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});

test("failed searches retain the query and retry instead of claiming no matches", async ({
  page,
  discovery,
}) => {
  let fail = true;
  await page.route("**/api/discovery?**", async (route) => {
    if (fail)
      await route.fulfill({
        status: 503,
        contentType: "application/json",
        body: '{"detail":"Unavailable"}',
      });
    else await route.continue();
  });
  await page.goto(`/search?q=${discovery.token}+binary+tree`);
  await expect(
    page
      .getByRole("alert")
      .filter({ hasText: "Unable to load discovery results" }),
  ).toContainText("Unable to load discovery results");
  await expect(
    page.getByText("No playgrounds found.", { exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("textbox", { name: "Search playgrounds and users" }),
  ).toHaveValue(`${discovery.token} binary tree`);
  fail = false;
  await page.getByRole("button", { name: "Retry", exact: true }).click();
  await expect(
    page.getByRole("heading", {
      name: `${discovery.token} Binary example`,
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page
      .getByRole("alert")
      .filter({ hasText: "Unable to load discovery results" }),
  ).toHaveCount(0);
});

test("empty Users results offer a route back to Browse", async ({ page }) => {
  await page.goto("/search?q=missing_discovery_person_7f1a9c&scope=users");
  await expect(
    page.getByText("No users found.", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("link", { name: "Browse playgrounds", exact: true })
    .click();
  await expect(page).toHaveURL(/\/browse$/);
});

test("public cards dim only their backgrounds and user cards navigate only outside text", async ({
  page,
  discovery,
}) => {
  await page.goto(`/search?q=${discovery.token}`);
  const card = page
    .getByRole("article")
    .filter({ hasText: `@${discovery.newcomer}` });
  const username = card.getByText(`@${discovery.newcomer}`, { exact: true });
  const background = await card.evaluate(
    (element) => getComputedStyle(element).backgroundColor,
  );
  const textColor = await username.evaluate(
    (element) => getComputedStyle(element).color,
  );
  await username.click();
  await expect(page).toHaveURL(/\/search\?/);
  await expect(username).toHaveCSS("user-select", "text");
  await card.getByText("No publications yet", { exact: true }).click();
  await expect(page).toHaveURL(/\/search\?/);
  await card.hover();
  await expect(card).toHaveCSS("opacity", "1");
  await expect
    .poll(() =>
      card.evaluate((element) => getComputedStyle(element).backgroundColor),
    )
    .not.toBe(background);
  await expect(username).toHaveCSS("color", textColor);
  const playground = page
    .getByRole("region", { name: "Playgrounds", exact: true })
    .getByRole("article")
    .first();
  const playgroundBackground = await playground.evaluate(
    (element) => getComputedStyle(element).backgroundColor,
  );
  await playground.hover();
  await expect(playground).toHaveCSS("opacity", "1");
  await expect
    .poll(() =>
      playground.evaluate(
        (element) => getComputedStyle(element).backgroundColor,
      ),
    )
    .not.toBe(playgroundBackground);
  await card.getByRole("link").click({ position: { x: 4, y: 4 } });
  await expect(page).toHaveURL(new RegExp(`/users/${discovery.newcomer}$`));
});
