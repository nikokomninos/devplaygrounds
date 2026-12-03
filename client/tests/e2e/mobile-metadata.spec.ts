import { randomUUID } from "node:crypto";
import { test as base, expect, django } from "./fixtures";

const title = `\`${"LongIdentifier".repeat(6)}\` example`;
const description =
  "Read this `ExampleType` before editing. This explanation fits a wide screen but needs extra lines on a narrow phone.";
const authorName = "A long author name with an unbroken " + "Name".repeat(10);
const tagPrefix = "m" + randomUUID().replaceAll("-", "").slice(0, 8);
const tags = [
  `${tagPrefix}_algorithms`,
  `${tagPrefix}_cpp`,
  `${tagPrefix}_examples`,
  `${tagPrefix}_metadata`,
  `${tagPrefix}_${"x".repeat(20)}`,
];
const test = base.extend<{ metadataId: string }>({
  metadataId: async ({ publicUsername }, provide) => {
    const id = randomUUID();
    const content = JSON.stringify({ title, description, tags, authorName });
    await django(`
import json
from django.utils import timezone
from api.models import User, Playground, Tag
content = json.loads(${JSON.stringify(content)})
author = User.objects.get(username='${publicUsername}')
author.display_name = content['authorName']
author.save()
p = Playground.objects.create(id='${id}', author=author, title=content['title'], description=content['description'], markdown='# Example', source='int main() { return 0; }', status='PUBLISHED', public_version=1, published_at=timezone.now())
p.tags.set([Tag.objects.get_or_create(name=name)[0] for name in content['tags']])
`);
    try {
      await provide(id);
    } finally {
      await django(
        `from api.models import Playground, Tag; Playground.objects.filter(id='${id}').delete(); Tag.objects.filter(playgrounds__isnull=True, name__in=${JSON.stringify(tags)}).delete()`,
      );
    }
  },
});
test.use({ reducedMotion: "reduce" });

for (const theme of ["light", "dark"]) {
  test.describe(theme, () => {
    test.beforeEach(async ({ page }) => {
      await page.addInitScript(
        (value) => localStorage.setItem("theme", value),
        theme,
      );
    });
    test("mobile metadata wraps in separate rows and Read more responds to resizing", async ({
      page,
      metadataId,
      publicUsername,
    }) => {
      await page.setViewportSize({ width: 320, height: 640 });
      await page.goto(`/playgrounds/${metadataId}`);
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      const heading = page.getByRole("heading", {
        name: title.replaceAll("`", ""),
        exact: true,
      });
      const header = page.locator("main header");
      await expect(heading).toBeVisible();
      expect((await heading.boundingBox())!.width).toBe(
        (await header.boundingBox())!.width,
      );
      expect(
        await heading.evaluate(
          (element) => element.scrollWidth <= element.clientWidth,
        ),
      ).toBe(true);
      const author = header.getByRole("link", {
        name: authorName,
        exact: true,
      });
      expect(
        await author.evaluate(
          (element) =>
            element.parentElement!.scrollWidth <=
            element.parentElement!.clientWidth,
        ),
      ).toBe(true);
      const preview = header.getByRole("button", {
        name: "Read full description",
      });
      await expect(
        preview.getByText("Read more", { exact: true }),
      ).toBeVisible();
      await preview.click();
      const dialog = page.getByRole("dialog", {
        name: "Description",
        exact: true,
      });
      await expect(dialog).toContainText(description.replaceAll("`", ""));
      await page.keyboard.press("Escape");
      await expect(dialog).toHaveCount(0);
      await expect(preview).toBeFocused();
      await expect(
        header.getByRole("link", { name: "Edit", exact: true }),
      ).toHaveCount(0);
      await expect(
        header.getByRole("button", { name: "Reset", exact: true }),
      ).toBeDisabled();
      await expect(
        header.getByRole("list", { name: "Tags" }).getByRole("link"),
      ).toHaveCount(5);
      expect(
        await header.evaluate(
          (element) => element.scrollWidth <= element.clientWidth,
        ),
      ).toBe(true);
      await page.setViewportSize({ width: 767, height: 800 });
      await expect(preview.getByText("Read more", { exact: true })).toHaveCount(
        0,
      );
      await page.setViewportSize({ width: 320, height: 640 });
      await expect(
        preview.getByText("Read more", { exact: true }),
      ).toBeVisible();
      await page.setViewportSize({ width: 1280, height: 900 });
      const desktopPreview = preview.locator(":scope > span").first();
      expect(
        await desktopPreview.evaluate(
          (element) => getComputedStyle(element).textOverflow,
        ),
      ).toBe("ellipsis");
      expect(
        await desktopPreview.evaluate(
          (element) => element.scrollWidth > element.clientWidth,
        ),
      ).toBe(true);
      await expect(
        preview.getByText("Read more", { exact: true }),
      ).toBeHidden();
      await author.click();
      await expect(page).toHaveURL(new RegExp(`/users/${publicUsername}$`));
    });

    test("short metadata keeps description access, username fallback, and the desktop row", async ({
      page,
      metadataId,
      publicUsername,
    }) => {
      await django(
        `from api.models import User, Playground; User.objects.filter(username='${publicUsername}').update(display_name=''); p=Playground.objects.get(id='${metadataId}'); p.title='Short title'; p.description='Short description.'; p.save(); p.tags.clear()`,
      );
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(`/playgrounds/${metadataId}`);
      const header = page.locator("main header");
      const preview = header.getByRole("button", {
        name: "Read full description",
      });
      await expect(
        header.getByRole("link", { name: publicUsername, exact: true }),
      ).toBeVisible();
      await expect(header.getByRole("list", { name: "Tags" })).toHaveCount(0);
      await expect(preview.getByText("Read more", { exact: true })).toHaveCount(
        0,
      );
      await preview.click();
      await expect(
        page.getByRole("dialog", { name: "Description" }),
      ).toContainText("Short description.");
      await page.getByRole("button", { name: "Close Description" }).click();
      await expect(preview).toBeFocused();
      const reset = header.getByRole("button", { name: "Reset", exact: true });
      const headerBox = (await header.boundingBox())!;
      const resetBox = (await reset.boundingBox())!;
      expect(resetBox.x + resetBox.width).toBe(headerBox.x + headerBox.width);
      expect((await preview.boundingBox())!.y).toBeGreaterThan(
        (await header.getByRole("heading").boundingBox())!.y,
      );
      expect(
        await header
          .getByRole("heading")
          .evaluate((element) => getComputedStyle(element).fontSize),
      ).toBe("18px");
      expect(
        await preview.evaluate((element) => getComputedStyle(element).fontSize),
      ).toBe("14px");
      await page.setViewportSize({ width: 1280, height: 900 });
      await expect
        .poll(() =>
          header.evaluate((element) => getComputedStyle(element).flexDirection),
        )
        .toBe("row");
      expect(
        await header
          .getByRole("heading")
          .evaluate((element) => getComputedStyle(element).whiteSpace),
      ).toBe("nowrap");
      await expect(preview.getByText("Read more", { exact: true })).toHaveCount(
        0,
      );
      await expect(reset).toBeDisabled();
    });
  });
}
