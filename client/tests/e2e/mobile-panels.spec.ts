import { test as base, expect } from "@playwright/test";

const longDocumentation = Array.from(
  { length: 80 },
  (_, index) =>
    `## Section ${index}\n\nDocumentation that should scroll within its panel rather than stretching the page.\n`,
).join("\n");
const test = base.extend<{ panelId: string }>({
  panelId: async ({ page }, provide) => {
    await page.goto("/dashboard");
    const response = await page.request.post("/api/playgrounds", {
      data: {
        request_id: crypto.randomUUID(),
        title: "Mobile panel verification",
        description: "Disposable layout fixture.",
        markdown: longDocumentation,
        source: "int main() { return 0; }\n",
        arguments: "",
        tags: [],
        language: "cpp",
      },
    });
    expect(response.status()).toBe(201);
    const saved = await response.json();

    try {
      await provide(saved.id);
    } finally {
      const current = await page.request.get(`/api/me/playgrounds/${saved.id}`);
      if (current.ok()) {
        const latest = await current.json();
        expect(
          (
            await page.request.delete(
              `/api/playgrounds/${saved.id}?version=${latest.version}`,
            )
          ).status(),
        ).toBe(204);
      }
    }
  },
});

test.use({
  storageState: process.env.PLAYWRIGHT_AUTH_STATE,
  reducedMotion: "reduce",
  hasTouch: true,
});
test.skip(
  !process.env.PLAYWRIGHT_AUTH_STATE,
  "Provide the disposable development session.",
);
test.setTimeout(60_000);

for (const theme of ["light", "dark"]) {
  test.describe(theme, () => {
    test.beforeEach(async ({ page }) => {
      await page.addInitScript(
        (value) => localStorage.setItem("theme", value),
        theme,
      );
    });

    test("reader documentation stays bounded and scrolls independently on mobile", async ({
      page,
      panelId,
    }) => {
      expect(
        (
          await page.request.post(`/api/playgrounds/${panelId}/publish`, {
            data: { version: 1 },
          })
        ).status(),
      ).toBe(200);
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(`/playgrounds/${panelId}`);
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      const docs = page.getByRole("region", {
        name: "Documentation",
        exact: true,
      });
      const source = page.getByRole("region", {
        name: "Source code and arguments",
        exact: true,
      });
      await expect(page.locator(".monaco-editor")).toBeVisible();
      const docsBox = (await docs.boundingBox())!;
      const sourceBox = (await source.boundingBox())!;
      expect(docsBox.height).toBe(384);
      expect(sourceBox.height).toBe(512);
      expect(sourceBox.y - (docsBox.y + docsBox.height)).toBe(8);
      const heading = docs.getByText("Documentation", { exact: true });
      const headerBefore = await heading.boundingBox();
      await docs.hover();
      await page.mouse.wheel(0, 700);
      await expect
        .poll(() =>
          docs.evaluate((element) =>
            Math.max(
              ...[...element.querySelectorAll("div")].map(
                (node) => node.scrollTop,
              ),
            ),
          ),
        )
        .toBeGreaterThan(0);
      expect((await heading.boundingBox())!.y).toBe(headerBefore!.y);
      await page.setViewportSize({ width: 640, height: 360 });
      await expect
        .poll(() => docs.boundingBox().then((box) => box!.height))
        .toBe(256);
      expect((await source.boundingBox())!.height).toBe(384);
      await page.getByRole("button", { name: "Terminal", exact: true }).click();
      await expect(
        page.getByLabel("Execution terminal", { exact: true }),
      ).toBeVisible();
      expect((await source.boundingBox())!.height).toBe(384);
      // The editor area includes Monaco's optional Vim status bar.
      expect(
        (await source.locator(":scope > div").nth(1).boundingBox())!.height,
      ).toBeGreaterThanOrEqual(160);
      await page
        .getByRole("button", { name: "Arguments", exact: true })
        .click();
      const entry = page.getByRole("textbox", { name: "Add argument" });
      await entry.fill("reader edit");
      await expect(entry).toBeFocused();
      await page.getByRole("button", { name: "Done", exact: true }).click();
      await page.getByRole("button", { name: "Reset", exact: true }).click();
      await page
        .getByRole("button", { name: "Reset playground", exact: true })
        .click();
      await page
        .getByRole("button", { name: "Arguments", exact: true })
        .click();
      await expect(entry).toHaveValue("");
      await page.getByRole("button", { name: "Done", exact: true }).click();
      await expect(
        page.getByRole("button", { name: "Terminal", exact: true }),
      ).toHaveAttribute("aria-expanded", "true");
      const monaco = await page.locator(".monaco-editor").elementHandle();
      await page.setViewportSize({ width: 1280, height: 900 });
      await expect
        .poll(() => docs.boundingBox().then((box) => box!.y))
        .toBe((await source.boundingBox())!.y);
      expect((await docs.boundingBox())!.height).toBe(
        (await source.boundingBox())!.height,
      );
      expect(await monaco!.evaluate((element) => element.isConnected)).toBe(
        true,
      );
      expect(
        await page.getByTestId("playground-workspace").evaluate((element) => ({
          border: getComputedStyle(element).borderTopWidth,
          gap: getComputedStyle(element).gap,
        })),
      ).toEqual({ border: "1px", gap: "0px" });
      const current = await (
        await page.request.get(`/api/me/playgrounds/${panelId}`)
      ).json();
      const {
        title,
        description,
        language,
        source: code,
        arguments: args,
        tags,
        version,
      } = current;
      expect(
        (
          await page.request.put(`/api/playgrounds/${panelId}`, {
            data: {
              title,
              description,
              language,
              source: code,
              arguments: args,
              tags,
              version,
              markdown: "# Short documentation",
            },
          })
        ).status(),
      ).toBe(200);
      await page.setViewportSize({ width: 390, height: 844 });
      await page.reload();
      await expect(
        docs.getByRole("heading", { name: "Short documentation" }),
      ).toBeVisible();
      expect((await docs.boundingBox())!.height).toBe(384);
    });

    test("draft Write and Preview keep their bounds while controls and preferences remain usable", async ({
      page,
      panelId,
    }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(`/playgrounds/${panelId}/edit`);
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      const docs = page.getByRole("region", {
        name: "Documentation",
        exact: true,
      });
      const source = page.getByRole("region", {
        name: "Source code and arguments",
        exact: true,
      });
      const markdown = page.getByRole("textbox", {
        name: "Markdown documentation",
      });
      await page.getByRole("tab", { name: "Write", exact: true }).click();
      await expect(markdown).toHaveValue(longDocumentation);
      expect((await docs.boundingBox())!.height).toBe(384);
      expect((await source.boundingBox())!.height).toBe(512);
      expect(
        await markdown.evaluate(
          (element) => element.scrollHeight > element.clientHeight,
        ),
      ).toBe(true);
      await page.getByRole("tab", { name: "Preview", exact: true }).click();
      await expect(
        docs.getByRole("heading", { name: "Section 0", exact: true }),
      ).toBeVisible();
      expect((await docs.boundingBox())!.height).toBe(384);
      await docs.hover();
      await page.mouse.wheel(0, 700);
      await expect
        .poll(() =>
          docs.evaluate((element) =>
            Math.max(
              ...[...element.querySelectorAll("div")].map(
                (node) => node.scrollTop,
              ),
            ),
          ),
        )
        .toBeGreaterThan(0);
      await page.getByRole("tab", { name: "Write", exact: true }).click();
      await markdown.fill("# Short documentation");
      expect((await docs.boundingBox())!.height).toBe(384);
      await page.getByRole("button", { name: "Save", exact: true }).click();
      await expect(page.getByText("Saved", { exact: true })).toBeVisible();
      expect(
        (
          await (
            await page.request.get(`/api/me/playgrounds/${panelId}`)
          ).json()
        ).markdown,
      ).toBe("# Short documentation");
      await page
        .getByRole("button", { name: "Editor settings", exact: true })
        .click();
      await page.getByLabel("Font size").click();
      await page.getByRole("option", { name: "18px", exact: true }).click();
      await page.getByRole("button", { name: "Close Editor settings" }).click();
      const editor = page.getByRole("textbox", { name: "C++ source code" });
      await editor.focus();
      await page.keyboard.press("ControlOrMeta+a");
      await page.keyboard.type("x");
      await expect(page.locator(".view-lines")).toContainText("x");
      await page.keyboard.press("ControlOrMeta+z");
      await expect(page.locator(".view-lines")).toContainText("int main()");
      await page.setViewportSize({ width: 640, height: 360 });
      await expect
        .poll(() => docs.boundingBox().then((box) => box!.height))
        .toBe(256);
      expect((await source.boundingBox())!.height).toBe(384);
      await page.getByRole("button", { name: "Terminal", exact: true }).click();
      await expect(
        page.getByLabel("Execution terminal", { exact: true }),
      ).toBeVisible();
      expect((await source.boundingBox())!.height).toBe(384);
      expect(
        (await source.locator(":scope > div").nth(1).boundingBox())!.height,
      ).toBeGreaterThanOrEqual(160);
      await page
        .getByRole("button", { name: "Arguments", exact: true })
        .click();
      const entry = page.getByRole("textbox", { name: "Add argument" });
      await entry.fill("pending argument");
      await expect(entry).toBeFocused();
      await page.getByRole("button", { name: "Done", exact: true }).click();
      await page.setViewportSize({ width: 1280, height: 900 });
      expect((await docs.boundingBox())!.height).toBe(
        (await source.boundingBox())!.height,
      );
      await page
        .getByRole("button", { name: "Editor settings", exact: true })
        .click();
      await expect(page.getByLabel("Font size")).toHaveText("18px", {
        useInnerText: true,
      });
      await page.getByRole("button", { name: "Close Editor settings" }).click();
      await page
        .getByRole("button", { name: "Arguments", exact: true })
        .click();
      await expect(entry).toHaveValue("pending argument");
      await page.getByRole("button", { name: "Done", exact: true }).click();
    });
  });
}
