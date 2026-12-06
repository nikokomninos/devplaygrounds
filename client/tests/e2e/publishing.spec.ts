import { test, expect } from "@playwright/test";

const publicId = process.env.PLAYWRIGHT_PUBLIC_PLAYGROUND_ID;
const username = process.env.PLAYWRIGHT_PUBLIC_PLAYGROUND_USERNAME;

test.describe("public playground readers", () => {
  test.skip(
    !publicId || !username,
    "Provide a disposable published playground ID and author username.",
  );

  for (const mobile of [false, true]) {
    for (const theme of ["Light", "Dark"]) {
      test(`temporary experiments on ${mobile ? "mobile" : "desktop"} in ${theme.toLowerCase()} theme`, async ({
        page,
      }) => {
        if (mobile) await page.setViewportSize({ width: 390, height: 844 });

        await page.goto(`/playgrounds/${publicId}`);
        if (mobile) {
          await page.getByRole("button", { name: "Open navigation" }).click();
          await page
            .getByRole("button", { name: "Theme", exact: true })
            .click();
          await page.getByRole("button", { name: theme, exact: true }).click();
        } else {
          await page.getByRole("button", { name: "Choose theme" }).click();
          await page
            .getByRole("menuitem", { name: theme, exact: true })
            .click();
        }
        await expect(page.getByTestId("playground-workspace")).toBeVisible();
        await expect(
          page.getByRole("region", { name: "Documentation", exact: true }),
        ).toBeVisible();
        await expect(
          page.getByRole("tab", { name: "Write", exact: true }),
        ).toHaveCount(0);
        await expect(
          page.getByRole("button", { name: "Save", exact: true }),
        ).toHaveCount(0);
        await expect(
          page.getByRole("button", { name: "Settings", exact: true }),
        ).toHaveCount(0);
        await expect(
          page.getByRole("link", { name: "Edit", exact: true }),
        ).toHaveCount(0);
        const editor = page.getByRole("textbox", { name: "C++ source code" });
        await expect(editor).toBeAttached();
        await expect(page.locator(".monaco-editor")).toBeVisible();
        const loaded = await page.locator(".view-lines").innerText();
        const modifier = await page.evaluate(() =>
          navigator.userAgent.includes("Macintosh") ? "Meta" : "Control",
        );
        const reset = page.getByRole("button", { name: "Reset", exact: true });
        await expect(reset).toBeDisabled();
        await editor.focus();
        await page.keyboard.press(`${modifier}+a`);
        await page.keyboard.type("// temporary reader experiment");
        await expect(page.locator(".view-lines")).toContainText(
          "temporary reader experiment",
        );
        await page
          .getByRole("button", { name: "Arguments", exact: true })
          .click();
        const argumentsInput = page.getByRole("textbox", {
          name: "Add argument",
        });
        const originalArguments = await argumentsInput.inputValue();
        await argumentsInput.fill("temporary argument");
        await page
          .getByRole("button", { name: "Add argument", exact: true })
          .click();
        await expect(
          page.getByRole("button", {
            name: "Remove argument 1: temporary argument",
          }),
        ).toBeVisible();
        await argumentsInput.fill("pending argument");
        await page.getByRole("button", { name: "Done", exact: true }).click();

        for (const dismissal of [
          "Cancel",
          "Escape",
          "Close Reset playground",
          "outside",
        ]) {
          await reset.click();
          const dialog = page.getByRole("dialog", {
            name: "Reset playground?",
          });
          await expect(dialog).toBeVisible();
          await expect(
            dialog.getByRole("button", { name: "Cancel", exact: true }),
          ).toBeFocused();

          if (dismissal === "Escape") await page.keyboard.press("Escape");
          else if (dismissal === "outside") await page.mouse.click(5, 5);
          else
            await dialog
              .getByRole("button", { name: dismissal, exact: true })
              .click();

          await expect(dialog).toHaveCount(0);
          await expect(reset).toBeFocused();
          await page
            .getByRole("button", { name: "Arguments", exact: true })
            .click();
          await expect(argumentsInput).toHaveValue("pending argument");
          await page.getByRole("button", { name: "Done", exact: true }).click();
          await expect(page.locator(".view-lines")).toContainText(
            "temporary reader experiment",
          );
        }

        await reset.click();
        await page
          .getByRole("button", { name: "Reset playground", exact: true })
          .click();
        await expect(page.getByRole("dialog")).toHaveCount(0);
        await expect(editor).toBeFocused();
        await expect(reset).toBeDisabled();
        await page
          .getByRole("button", { name: "Arguments", exact: true })
          .click();
        await expect(argumentsInput).toHaveValue(originalArguments);
        await page.getByRole("button", { name: "Done", exact: true }).click();
        await expect
          .poll(() => page.locator(".view-lines").innerText())
          .toBe(loaded);
        await page.keyboard.press(`${modifier}+z`);
        // Monaco retains its existing undo grouping, which can include the last typed word.
        await expect(page.locator(".view-lines")).toContainText(
          "temporary reader",
        );
        await expect(reset).toBeEnabled();
        await editor.focus();
        await page.keyboard.press(`${modifier}+a`);
        await page.keyboard.type("// discarded on reload");
        await page.reload();
        await expect
          .poll(() => page.locator(".view-lines").innerText())
          .toBe(loaded);
        await expect(
          page.getByRole("button", { name: "Run", exact: true }),
        ).toBeEnabled();
        await page.locator(`a[href="/users/${username}"]`).click();
        await expect(page).toHaveURL(new RegExp(`/users/${username}$`));
        await expect(
          page.locator(`a[href="/playgrounds/${publicId}"]`),
        ).toBeVisible();
        const card = page
          .getByRole("article")
          .filter({ has: page.locator(`a[href="/playgrounds/${publicId}"]`) });
        await card.getByRole("heading").locator("span").first().click();
        await expect(page).toHaveURL(new RegExp(`/users/${username}$`));
        await card.getByLabel("Code preview").click();
        await expect(page).toHaveURL(new RegExp(`/users/${username}$`));
        await card.getByRole("button", { name: "Expand code" }).click();
        await expect(page.getByLabel("Full source code")).toBeVisible();
        await page.getByRole("button", { name: "Close Saved source" }).click();
        await card.click({ position: { x: 10, y: 10 } });
        await expect(page).toHaveURL(new RegExp(`/playgrounds/${publicId}$`));
      });
    }
  }

  for (const phase of ["QUEUED", "RUNNING"]) {
    test(`Reset preserves ${phase.toLowerCase()} execution and output`, async ({
      page,
    }) => {
      const controls: string[] = [];
      const job = {
        id: "reset-test-run",
        state: phase === "QUEUED" ? "QUEUED" : "ACTIVE",
        phase,
        outcome: "",
        events: [],
        done: false,
        cancel_requested: false,
        runtime_started_at:
          phase === "RUNNING" ? new Date().toISOString() : null,
        runtime_seconds: 60,
      };
      let sentStatus = false;
      await page.route("**/api/executions{,/**}", async (route) => {
        const url = new URL(route.request().url());

        if (url.pathname.endsWith("/events")) {
          if (sentStatus) return;

          sentStatus = true;
          await route.fulfill({
            contentType: "text/event-stream",
            body: `data: ${JSON.stringify(job)}\n\n`,
          });
        } else if (url.pathname.endsWith("/terminal-ticket")) {
          await route.fulfill({ json: { ticket: "test-ticket" } });
        } else if (url.pathname.endsWith("/reset-test-run")) {
          controls.push(route.request().postDataJSON()?.type);
          await route.fulfill({ json: job });
        } else {
          await route.fulfill({ json: job });
        }
      });
      await page.routeWebSocket("**/ws/executions/reset-test-run", (socket) => {
        socket.onMessage((message) => {
          const frame = JSON.parse(String(message));

          if (frame.ticket)
            socket.send(
              JSON.stringify({
                type: "snapshot",
                events: [
                  {
                    type: "output",
                    data: Buffer.from("Existing run output").toString("base64"),
                  },
                  {
                    type: "diagnostics",
                    data: Buffer.from("Existing diagnostics").toString(
                      "base64",
                    ),
                  },
                ],
              }),
            );
          else controls.push(frame.type);
        });
      });
      await page.goto(`/playgrounds/${publicId}`);
      const editor = page.getByRole("textbox", { name: "C++ source code" });
      await expect(editor).toBeAttached();
      await expect(page.locator(".monaco-editor")).toBeVisible();
      const loaded = await page.locator(".view-lines").innerText();
      await editor.focus();
      await page.keyboard.type("// experiment\n");
      await page.getByRole("button", { name: "Run", exact: true }).click();
      const execution = page.getByRole("region", {
        name: "Execution",
        exact: true,
      });
      await expect(execution).toContainText(
        phase === "QUEUED" ? "Queued" : "Running ·",
      );

      if (phase === "RUNNING") {
        await expect(page.getByLabel("Execution terminal")).toContainText(
          "Existing run output",
        );
        await expect(page.getByLabel("Compiler diagnostics")).toContainText(
          "Existing diagnostics",
        );
      }

      await page.getByRole("button", { name: "Reset", exact: true }).click();
      await page
        .getByRole("button", { name: "Reset playground", exact: true })
        .click();
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await expect
        .poll(() => page.locator(".view-lines").innerText())
        .toBe(loaded);
      await expect(execution).toContainText(
        phase === "QUEUED" ? "Queued" : "Running ·",
      );
      await expect(
        page.getByRole("button", { name: "Stop", exact: true }),
      ).toBeEnabled();
      await expect(execution).toContainText(
        "Code or arguments changed since this run.",
      );

      if (phase === "RUNNING") {
        await expect(page.getByLabel("Execution terminal")).toContainText(
          "Existing run output",
        );
        await expect(page.getByLabel("Compiler diagnostics")).toContainText(
          "Existing diagnostics",
        );
      }

      expect(controls.filter((type) => type !== "resize")).toEqual([]);
    });
  }
});

test.describe("author publication", () => {
  test.skip(
    !process.env.PLAYWRIGHT_AUTH_STATE,
    "Provide an onboarded disposable Clerk session.",
  );
  test.use({ storageState: process.env.PLAYWRIGHT_AUTH_STATE });

  test("publication validation stays in a dialog without shifting the editor", async ({
    page,
  }) => {
    await page.goto("/dashboard");
    const created = await page.request.post("/api/playgrounds", {
      data: {
        request_id: crypto.randomUUID(),
        title: "",
        description: "",
        markdown: "",
        source: " ",
      },
    });
    expect(created.status()).toBe(201);
    const saved = await created.json();

    try {
      await page.goto(`/playgrounds/${saved.id}/edit`);
      const workspace = page.getByTestId("playground-workspace");
      const before = await workspace.boundingBox();
      let submissions = 0;
      page.on("request", (request) => {
        if (
          request.method() === "POST" &&
          request.url().endsWith(`/${saved.id}/publish`)
        )
          submissions += 1;
      });
      await page.getByRole("button", { name: "Publish", exact: true }).click();
      const dialog = page.getByRole("alertdialog", {
        name: "Cannot publish playground",
      });
      await expect(dialog).toBeVisible();
      await expect(dialog).toContainText(
        "Title (Settings): Enter a title before publishing.",
      );
      await expect(dialog).toContainText(
        "Description (Settings): Enter a description before publishing.",
      );
      await expect(dialog).toContainText(
        "Documentation (Write): Add documentation before publishing.",
      );
      await expect(dialog).toContainText(
        "Source code (code editor): Add source code before publishing.",
      );
      await expect(dialog.getByRole("button")).toHaveCount(1);
      await expect(
        dialog.getByRole("button", { name: "Close", exact: true }),
      ).toBeFocused();
      expect(await workspace.boundingBox()).toEqual(before);
      expect(submissions).toBe(0);
      await page.keyboard.press("Shift+Tab");
      await expect(
        dialog.getByText(/Fix the following fields, then try again/),
      ).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(dialog).toHaveCount(0);
      await expect(
        page.getByRole("button", { name: "Publish", exact: true }),
      ).toBeFocused();
      const unchanged = await page.request.get(
        `/api/me/playgrounds/${saved.id}`,
      );
      expect(await unchanged.json()).toMatchObject({
        status: "DRAFT",
        title: "",
        description: "",
        markdown: "",
        source: " ",
      });
    } finally {
      const current = await page.request.get(`/api/me/playgrounds/${saved.id}`);
      if (current.ok()) {
        const record = await current.json();
        await page.request.delete(
          `/api/playgrounds/${saved.id}?version=${record.version}`,
        );
      }
    }
  });

  test("publish saved content, reject dirty publication, and unpublish without saving local edits", async ({
    page,
    browser,
  }) => {
    await page.goto("/dashboard");
    const created = await page.request.post("/api/playgrounds", {
      data: {
        request_id: crypto.randomUUID(),
        title: "Publishing acceptance",
        description: "A complete public example.",
        markdown: "# Publishing acceptance\n\nDocumentation.",
        source: "int main() {}\n",
      },
    });
    expect(created.status()).toBe(201);
    const saved = await created.json();
    const reader = await browser.newContext();

    try {
      await page.goto(`/playgrounds/${saved.id}/edit`);
      const editor = page.getByRole("textbox", { name: "C++ source code" });
      const selectAll = await page.evaluate(() =>
        navigator.userAgent.includes("Macintosh") ? "Meta+a" : "Control+a",
      );
      await editor.focus();
      await page.keyboard.press(selectAll);
      await page.keyboard.type("int main() { return 1; }\n");
      await expect(
        page.getByRole("button", { name: "Publish", exact: true }),
      ).toBeDisabled();
      await page.getByRole("button", { name: "Save", exact: true }).click();
      await expect(page.getByText("Saved", { exact: true })).toBeVisible();
      await page.getByRole("button", { name: "Publish", exact: true }).click();
      await expect(
        page.getByRole("alertdialog", { name: "Publish playground?" }),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Cancel", exact: true }),
      ).toBeFocused();
      await page
        .getByRole("button", { name: "Publish playground", exact: true })
        .click();
      await expect(
        page.getByRole("link", { name: "View Public", exact: true }),
      ).toHaveAttribute("href", `/playgrounds/${saved.id}`);
      await expect(page).toHaveURL(
        new RegExp(`/playgrounds/${saved.id}/edit$`),
      );
      const visitor = await reader.newPage();
      await visitor.goto(`/playgrounds/${saved.id}`);
      await expect(
        visitor
          .getByRole("heading", {
            name: "Publishing acceptance",
            exact: true,
          })
          .first(),
      ).toBeVisible();
      await editor.focus();
      await page.keyboard.press(selectAll);
      await page.keyboard.type("int main() { return 2; }\n");
      await page.keyboard.press("Control+s");
      await expect(
        page.getByRole("alertdialog", { name: "Update published playground?" }),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Cancel", exact: true }),
      ).toBeFocused();
      await page.getByRole("button", { name: "Cancel", exact: true }).click();
      await expect(page.getByRole("alertdialog")).toHaveCount(0);
      const unchanged = await page.request.get(
        `/api/me/playgrounds/${saved.id}`,
      );
      expect(await unchanged.json()).toMatchObject({
        source: "int main() { return 1; }\n",
      });

      await page.getByRole("button", { name: "Update", exact: true }).click();
      await page
        .getByRole("button", { name: "Update playground", exact: true })
        .click();
      await expect(page.getByText("Saved", { exact: true })).toBeVisible();
      await expect(page).toHaveURL(
        new RegExp(`/playgrounds/${saved.id}/edit$`),
      );
      await visitor.reload();
      await expect(visitor.locator(".view-lines")).toContainText("return 2");

      await editor.focus();
      await page.keyboard.press(selectAll);
      await page.keyboard.type("// unsaved private work");
      await page
        .getByRole("button", { name: "Unpublish", exact: true })
        .click();
      await expect(
        page.getByRole("button", { name: "Publish", exact: true }),
      ).toBeDisabled();
      await expect(page.locator(".view-lines")).toContainText(
        "unsaved private work",
      );
      await visitor.reload();
      await expect(
        visitor.getByText("Page not found", { exact: true }),
      ).toBeVisible();
      const persisted = await page.request.get(
        `/api/me/playgrounds/${saved.id}`,
      );
      expect(await persisted.json()).toMatchObject({
        status: "DRAFT",
        source: "int main() { return 2; }\n",
      });
    } finally {
      await reader.close();
      const response = await page.request.get(
        `/api/me/playgrounds/${saved.id}`,
      );

      if (response.ok()) {
        const current = await response.json();
        await page.request.delete(
          `/api/playgrounds/${saved.id}?version=${current.version}`,
        );
      }
    }
  });
});

test("anonymous readers run temporary code and keep output private", async ({
  page,
  browser,
}) => {
  test.skip(
    !publicId || process.env.EXECUTION_INTEGRATION !== "1",
    "Requires a published fixture and provisioned execution worker.",
  );
  test.setTimeout(90000);
  await page.goto(`/playgrounds/${publicId}`);
  const editor = page.getByRole("textbox", { name: "C++ source code" });
  await editor.focus();
  await page.keyboard.press("Control+a");
  await page.keyboard.insertText(
    '#include <iostream>\nint main(int argc, char** argv) { std::cout << "ANON_OK:" << (argc > 1 ? argv[1] : "none") << std::endl; }',
  );
  await page.getByRole("button", { name: "Arguments", exact: true }).click();
  await page
    .getByRole("textbox", { name: "Add argument" })
    .fill("reader argument");
  await page.getByRole("button", { name: "Add argument", exact: true }).click();
  await page.getByRole("button", { name: "Done", exact: true }).click();
  const submission = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/executions") &&
      response.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Run", exact: true }).click();
  const accepted = await submission;
  expect(accepted.status()).toBe(202);
  const run = await accepted.json();
  const session = accepted.request().headers()["x-execution-session"];
  const other = await browser.newContext();

  try {
    const denied = await other.request.get(`/api/executions/${run.id}`, {
      headers: { "X-Execution-Session": session },
    });
    expect(denied.status()).toBe(404);
    await expect(page.getByLabel("Execution terminal")).toContainText(
      "ANON_OK:reader argument",
      { timeout: 60000 },
    );
    await expect(
      page.getByText("Finished successfully.", { exact: true }),
    ).toBeVisible({ timeout: 60000 });
    await page.reload();
    await expect(page.locator(".view-lines")).not.toContainText("ANON_OK");
  } finally {
    await other.close();
  }
});

test("fresh anonymous tabs share one outstanding-run limit and keep run access", async ({
  page,
  context,
}) => {
  test.skip(!publicId, "Requires a disposable published playground.");
  const second = await context.newPage();
  const pages = [page, second];
  await Promise.all(
    pages.map(async (tab) => {
      await tab.goto(`/playgrounds/${publicId}`);
      await tab.getByRole("textbox", { name: "C++ source code" }).focus();
      await tab.keyboard.press("Control+a");
      await tab.keyboard.insertText(
        "#include <unistd.h>\nint main(){char c;read(0,&c,1);}",
      );
    }),
  );
  const submissions = pages.map((tab) =>
    tab.waitForResponse(
      (response) =>
        response.url().endsWith("/api/executions") &&
        response.request().method() === "POST",
    ),
  );
  await Promise.all(
    pages.map((tab) =>
      tab.getByRole("button", { name: "Run", exact: true }).click(),
    ),
  );
  const responses = await Promise.all(submissions);
  expect(responses.map((response) => response.status()).sort()).toEqual([
    202, 429,
  ]);
  const accepted = responses.find((response) => response.status() === 202)!;
  const run = await accepted.json();
  const headers = {
    "X-Execution-Session": accepted.request().headers()["x-execution-session"],
  };

  try {
    const accessible = await context.request.get(`/api/executions/${run.id}`, {
      headers,
    });
    expect(accessible.status()).toBe(200);
  } finally {
    await context.request.post(`/api/executions/${run.id}`, {
      headers,
      data: { type: "stop" },
    });
    await second.close();
  }
});
