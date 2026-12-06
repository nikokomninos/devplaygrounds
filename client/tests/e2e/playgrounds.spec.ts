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
    execution_available: true,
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

        await page.getByLabel("Add tag").fill("Binary Search");
        await page.getByLabel("Add tag").press("Enter");
        await page.getByLabel("Add tag").fill("cpp");
        await page.getByLabel("Add tag").press("Enter");
        await page.getByRole("button", { name: "Apply", exact: true }).click();
        await expect(page.getByRole("dialog")).toHaveCount(0);
        await page.getByRole("tab", { name: "Write", exact: true }).click();
        await page
          .getByLabel("Markdown documentation")
          .fill("# Round trip\n\nSaved documentation.");

        await expect(
          page.getByRole("textbox", { name: "C++ source code" }),
        ).toBeVisible();

        await page.getByRole("textbox", { name: "C++ source code" }).focus();
        await page.keyboard.press("ControlOrMeta+a");
        await page.keyboard.insertText("int main() { return 0; }\n");
        await page.getByRole("button", { name: "Arguments" }).click();
        for (const argument of ["--name", "Ada Lovelace", ""]) {
          await page
            .getByRole("textbox", { name: "Add argument" })
            .fill(argument);
          await page.getByRole("button", { name: "Add argument" }).click();
        }

        await page.getByRole("button", { name: "Done", exact: true }).click();
        await page.getByRole("button", { name: "Save", exact: true }).click();
        await expect(page).toHaveURL(/\/playgrounds\/[^/]+\/edit$/);
        id = page.url().split("/").at(-2);
        await expect(page.getByText("Saved", { exact: true })).toBeVisible();
        await page.reload();
        await page
          .getByRole("button", { name: "Settings", exact: true })
          .click();

        await expect(page.getByLabel("Title", { exact: true })).toHaveValue(
          title,
        );

        await expect(
          page.getByRole("button", { name: "Remove tag binary_search" }),
        ).toBeVisible();

        await expect(
          page.getByRole("button", { name: "Remove tag cpp" }),
        ).toBeVisible();

        await page.getByRole("button", { name: "Cancel", exact: true }).click();
        await expect(page.getByRole("dialog")).toHaveCount(0);
        const persisted = await page.request.get(`/api/me/playgrounds/${id}`);
        expect(await persisted.json()).toMatchObject({
          source: "int main() { return 0; }\n",
          arguments: '"--name" "Ada Lovelace" ""',
          version: 1,
        });

        await page.getByRole("button", { name: "Arguments" }).click();
        await expect(
          page.getByRole("list", { name: "Arguments" }).getByRole("listitem"),
        ).toHaveCount(3);
        await expect(
          page.getByRole("button", { name: "Remove argument 2: Ada Lovelace" }),
        ).toBeVisible();

        await page.getByRole("button", { name: "Done", exact: true }).click();
        if (!mobile) {
          for (const theme of ["Light", "Dark"]) {
            await page.getByRole("button", { name: "Choose theme" }).click();
            await page
              .getByRole("menuitem", { name: theme, exact: true })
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
          .getByRole("button", { name: "Settings", exact: true })
          .click();

        await page
          .getByLabel("Title", { exact: true })
          .fill(title + " updated");

        await page.getByRole("button", { name: "Apply", exact: true }).click();
        await expect(page.getByRole("dialog")).toHaveCount(0);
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

        if (mobile)
          await page.getByRole("button", { name: "Open navigation" }).click();

        await page
          .getByRole("link", { name: "Dashboard", exact: true })
          .click();

        await expect(
          page.getByRole("heading", { name: title + " updated", exact: true }),
        ).toBeVisible();

        const card = page.getByRole("article").filter({
          has: page.getByRole("heading", {
            name: title + " updated",
            exact: true,
          }),
        });

        const beforeExpand = await card.boundingBox();
        await expect(card.getByLabel("Code preview")).toContainText(
          "int main()",
        );

        await card.getByRole("button", { name: "Playground actions" }).click();
        await page.getByRole("menuitem", { name: "View saved source" }).click();
        await expect(page.getByLabel("Full source code")).toContainText(
          "int main() { return 0; }",
        );

        await expect(page.getByLabel("Full source code")).not.toHaveAttribute(
          "contenteditable",
          "true",
        );

        await page.getByRole("button", { name: "Close Saved source" }).click();
        await expect(page.getByRole("dialog")).toHaveCount(0);
        await expect(
          card.getByRole("button", { name: "Playground actions" }),
        ).toBeFocused();

        const afterExpand = await card.boundingBox();
        expect(afterExpand!.height).toBeCloseTo(beforeExpand!.height, 0);
        await card.getByRole("button", { name: "Playground actions" }).click();
        await page.getByRole("menuitem", { name: "Edit", exact: true }).click();

        await page
          .getByRole("button", { name: "Settings", exact: true })
          .click();

        await page.getByRole("button", { name: "Delete", exact: true }).click();
        await page
          .getByRole("alertdialog")
          .getByRole("button", { name: "Delete", exact: true })
          .click();

        await expect(page).toHaveURL(/\/dashboard/);
        await expect(
          page.getByRole("heading", { name: title + " updated", exact: true }),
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

  test("real Monaco preserves source through preferences, Vim :w, shortcuts, and conflict locks", async ({
    page,
  }) => {
    await page.goto("/dashboard");
    const created = await page.request.post("/api/playgrounds", {
      data: {
        request_id: crypto.randomUUID(),
        title: "Vim acceptance",
        source: "int main() {}\n",
      },
    });

    expect(created.status()).toBe(201);
    const saved = await created.json();

    try {
      await page.goto(`/playgrounds/${saved.id}/edit`);
      await page
        .getByRole("button", { name: "Editor settings", exact: true })
        .click();

      await page.getByLabel("Font size").click();
      await page.getByRole("option", { name: "20px", exact: true }).click();
      await page.getByLabel("Word wrap", { exact: true }).check();
      await page.getByLabel("Vim mode", { exact: true }).check();
      await page.getByRole("button", { name: "Close Editor settings" }).click();
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await expect(page.getByText("Saved", { exact: true })).toBeVisible();
      await expect(page.getByText("--NORMAL--", { exact: true })).toBeVisible();
      const editor = page.getByRole("textbox", { name: "C++ source code" });
      await editor.focus();
      await page.keyboard.press("Escape");
      await page.keyboard.type("ggA");
      await page.keyboard.insertText(" // Vim edit");
      await page.keyboard.press("Escape");
      await page.keyboard.type(":w");
      await page.keyboard.press("Enter");
      await expect(page.getByText("Saved", { exact: true })).toBeVisible();
      const current = await (
        await page.request.get(`/api/me/playgrounds/${saved.id}`)
      ).json();

      expect(current.source).toContain("// Vim edit");
      expect(current.version).toBe(2);
      await editor.focus();
      await page.keyboard.type("A");
      await page.keyboard.insertText(" again");
      await page.keyboard.press("Escape");
      let release!: () => void;
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });

      let writes = 0;
      await page.route(`**/api/playgrounds/${saved.id}`, async (route) => {
        if (route.request().method() === "PUT") {
          writes += 1;
          await gate;
        }

        await route.continue();
      });

      try {
        await page.keyboard.press("ControlOrMeta+s");
        await expect(
          page.getByRole("status").filter({ hasText: "Saving changes" }),
        ).toBeVisible();

        await editor.focus();
        await page.keyboard.type(":w");
        await page.keyboard.press("Enter");
        release();
        await expect(page.getByText("Saved", { exact: true })).toBeVisible();
        expect(writes).toBe(1);
      } finally {
        release();
        await page.unroute(`**/api/playgrounds/${saved.id}`);
      }

      const beforeValidation = await (
        await page.request.get(`/api/me/playgrounds/${saved.id}`)
      ).json();

      await editor.focus();
      await page.keyboard.press("Escape");
      await page.keyboard.type("ggdGi");
      await page.keyboard.insertText("é".repeat(32_769));
      await page.keyboard.press("Escape");
      await page.keyboard.type(":w");
      await page.keyboard.press("Enter");
      await expect(page.getByRole("alert")).toContainText("Check the fields");
      const afterValidation = await (
        await page.request.get(`/api/me/playgrounds/${saved.id}`)
      ).json();

      expect(afterValidation.version).toBe(beforeValidation.version);
      await editor.focus();
      await page.keyboard.type("ggdGi");
      await page.keyboard.insertText(beforeValidation.source);
      await page.keyboard.press("Escape");
      await editor.focus();
      await page.keyboard.press("Control+M");
      await page.keyboard.press("Tab");
      await expect(editor).not.toBeFocused();
      await page
        .getByRole("button", { name: "Editor settings", exact: true })
        .click();

      await page.getByLabel("Vim mode", { exact: true }).uncheck();
      await page.getByRole("button", { name: "Close Editor settings" }).click();
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await expect(page.getByText("Saved", { exact: true })).toBeVisible();
      await page.reload();
      await page
        .getByRole("button", { name: "Editor settings", exact: true })
        .click();

      await expect(page.getByLabel("Font size")).toHaveText("20px", {
        useInnerText: true,
      });
      await expect(page.getByLabel("Word wrap", { exact: true })).toBeChecked();
      await page.getByLabel("Vim mode", { exact: true }).check();
      await page.getByRole("button", { name: "Close Editor settings" }).click();
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await expect(page.getByText("--NORMAL--", { exact: true })).toBeVisible();
      const latest = await (
        await page.request.get(`/api/me/playgrounds/${saved.id}`)
      ).json();

      const {
        title,
        description,
        language,
        markdown,
        source,
        arguments: commandLine,
        tags,
        version,
      } = latest;

      const concurrent = await page.request.put(
        `/api/playgrounds/${saved.id}`,
        {
          data: {
            title,
            description,
            language,
            markdown,
            source: source + "// concurrent\n",
            arguments: commandLine,
            tags,
            version,
          },
        },
      );

      expect(concurrent.status()).toBe(200);
      await editor.focus();
      await page.keyboard.press("Escape");
      await page.keyboard.type("ggA");
      await page.keyboard.insertText(" local");
      await page.keyboard.press("Escape");
      await page.keyboard.type(":w");
      await page.keyboard.press("Enter");
      await expect(page.getByRole("alert")).toContainText(/changed|conflict/i);
      await expect(
        page.getByRole("button", { name: "Save", exact: true }),
      ).toBeDisabled();

      await editor.focus();
      await page.keyboard.type(":w");
      await page.keyboard.press("Enter");
      const unchanged = await (
        await page.request.get(`/api/me/playgrounds/${saved.id}`)
      ).json();

      expect(unchanged.source).toBe(source + "// concurrent\n");
    } finally {
      page.on("dialog", (dialog) => dialog.accept());
      const latest = await page.request.get(`/api/me/playgrounds/${saved.id}`);

      if (latest.ok())
        await page.request.delete(
          `/api/playgrounds/${saved.id}?version=${(await latest.json()).version}`,
        );
    }
  });
});
