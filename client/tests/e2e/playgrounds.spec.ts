import { test, expect } from "@playwright/test";

test("signed-out visitors cannot open draft pages or use draft APIs", async ({
  page,
}) => {
  for (const path of [
    "/playgrounds/new",
    "/playgrounds/39b9fc6e-476a-467f-887c-e481e01d112c/edit",
  ]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/sign-in\?redirect_url=/);
  }
  const denied = await page.request.get("/api/me/playgrounds");
  expect(denied.status()).toBe(401);
  expect(denied.headers()["cache-control"]).toContain("no-store");
  expect((await denied.json()).code).toBe("not_authenticated");
  const sameOriginSave = await page.request.post("/api/playgrounds", {
    headers: { Origin: new URL(page.url()).origin },
    data: {},
  });
  expect(sameOriginSave.status()).toBe(401);
  expect((await sameOriginSave.json()).code).toBe("not_authenticated");
  const languages = await page.request.get("/api/languages");
  expect(languages.status()).toBe(200);
  expect((await languages.json())[0]).toMatchObject({
    key: "cpp",
    execution_available: false,
  });
});

test.describe("authenticated private drafts", () => {
  test.skip(
    !process.env.PLAYWRIGHT_AUTH_STATE,
    "Provide an onboarded disposable Clerk session to verify draft authoring in the real browser.",
  );
  test.use({ storageState: process.env.PLAYWRIGHT_AUTH_STATE });

  test("another account cannot read, update, or delete a draft", async ({
    page,
    browser,
  }) => {
    test.skip(
      !process.env.PLAYWRIGHT_OTHER_AUTH_STATE,
      "Provide a second disposable Clerk session for two-account browser checks.",
    );
    await page.goto("/dashboard");
    const created = await page.request.post("/api/playgrounds", {
      data: {
        request_id: crypto.randomUUID(),
        title: "Private ownership check",
      },
    });
    expect(created.status()).toBe(201);
    const saved = await created.json();
    const other = await browser.newContext({
      storageState: process.env.PLAYWRIGHT_OTHER_AUTH_STATE,
    });
    try {
      const visitor = await other.newPage();
      await visitor.goto("/dashboard");
      for (const response of [
        await other.request.get(`/api/me/playgrounds/${saved.id}`),
        await other.request.put(`/api/playgrounds/${saved.id}`, { data: {} }),
        await other.request.delete(`/api/playgrounds/${saved.id}?version=1`),
      ])
        expect(response.status()).toBe(404);
      await visitor.goto(`/playgrounds/${saved.id}/edit`);
      await expect(
        visitor.getByText("Page not found", { exact: true }),
      ).toBeVisible();
    } finally {
      await other.close();
      await page.request.delete(`/api/playgrounds/${saved.id}?version=1`);
    }
  });

  for (const mobile of [false, true]) {
    test(`save, reopen, edit, and delete on ${mobile ? "mobile" : "desktop"}`, async ({
      page,
    }) => {
      if (mobile) await page.setViewportSize({ width: 390, height: 844 });
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      const title = `Browser draft ${crypto.randomUUID()}`;
      let id: string | undefined;
      try {
        await page.goto("/playgrounds/new");
        await page.getByLabel("Title", { exact: true }).fill(title);
        await page
          .getByLabel("Description", { exact: true })
          .fill("Round-trip regression check");
        await page
          .getByLabel("Tags", { exact: true })
          .fill("Binary Search, cpp");
        await page
          .getByLabel("Markdown documentation")
          .fill("# Round trip\n\nSaved documentation.");
        await expect(
          page.getByRole("textbox", { name: "C++ source code" }),
        ).toBeVisible();
        await page.getByRole("textbox", { name: "C++ source code" }).focus();
        await page.keyboard.press("ControlOrMeta+a");
        await page.keyboard.insertText("int main() { return 0; }\n");
        await page.getByRole("button", { name: "Standard input" }).click();
        await page
          .getByLabel("Standard input", { exact: true })
          .fill("  input\n");
        await page.getByRole("button", { name: "Save", exact: true }).click();
        await expect(page).toHaveURL(/\/playgrounds\/[^/]+\/edit$/);
        id = page.url().split("/").at(-2);
        await expect(page.getByText("Saved", { exact: true })).toBeVisible();
        await page.reload();
        await expect(page.getByLabel("Title", { exact: true })).toHaveValue(
          title,
        );
        await expect(page.getByLabel("Markdown documentation")).toHaveValue(
          "# Round trip\n\nSaved documentation.",
        );
        await expect(page.getByLabel("Tags", { exact: true })).toHaveValue(
          "binary_search, cpp",
        );
        const persisted = await page.request.get(`/api/me/playgrounds/${id}`);
        expect(await persisted.json()).toMatchObject({
          source: "int main() { return 0; }\n",
          stdin: "  input\n",
          version: 1,
        });
        if (!mobile) {
          for (const theme of ["Light", "Dark"]) {
            await page.getByRole("button", { name: "Choose theme" }).click();
            await page
              .getByRole("button", { name: theme, exact: true })
              .click();
            await expect(page.locator("html")).toHaveAttribute(
              "data-theme",
              theme.toLowerCase(),
            );
            await expect(
              page.getByRole("textbox", { name: "C++ source code" }),
            ).toBeVisible();
            await expect(
              page.getByText("Unable to load this playground", { exact: true }),
            ).toHaveCount(0);
          }
        }
        await page
          .getByLabel("Title", { exact: true })
          .fill(title + " updated");
        await page.getByRole("button", { name: "Save", exact: true }).click();
        await expect(page.getByText("Saved", { exact: true })).toBeVisible();
        await page.getByRole("tab", { name: "Preview" }).click();
        await expect(
          page.getByRole("heading", { name: "Round trip" }),
        ).toBeVisible();
        const headingSize = await page
          .getByRole("heading", { name: "Round trip" })
          .evaluate((element) =>
            parseFloat(getComputedStyle(element).fontSize),
          );
        const paragraphSize = await page
          .getByText("Saved documentation.", { exact: true })
          .evaluate((element) =>
            parseFloat(getComputedStyle(element).fontSize),
          );
        expect(headingSize).toBeGreaterThan(paragraphSize);
        const documentation = await page
          .getByRole("region", { name: "Documentation", exact: true })
          .boundingBox();
        const code = await page
          .getByRole("region", { name: "Source code and input" })
          .boundingBox();
        if (mobile) expect(code!.y).toBeGreaterThan(documentation!.y);
        else expect(code!.x).toBeGreaterThan(documentation!.x);
        await page
          .getByRole("link", { name: "Dashboard", exact: true })
          .click();
        await expect(
          page.getByRole("link", { name: title + " updated", exact: true }),
        ).toBeVisible();
        await page
          .getByRole("link", { name: title + " updated", exact: true })
          .click();
        page.once("dialog", (dialog) => dialog.accept());
        await page.getByRole("button", { name: "Delete", exact: true }).click();
        await expect(page).toHaveURL(/\/dashboard/);
        await expect(
          page.getByRole("link", { name: title + " updated", exact: true }),
        ).toHaveCount(0);
        expect(errors).toEqual([]);
      } finally {
        if (id) {
          const response = await page.request.get(`/api/me/playgrounds/${id}`);
          if (response.ok()) {
            const saved = await response.json();
            await page.request.delete(
              `/api/playgrounds/${id}?version=${saved.version}`,
            );
          }
        }
      }
    });
  }
});
