import { test, expect, type Page } from "@playwright/test";

test.describe("draft execution with the Linux worker", () => {
  test.describe.configure({ mode: "serial" });
  test.skip(
    !process.env.PLAYWRIGHT_AUTH_STATE ||
      process.env.EXECUTION_INTEGRATION !== "1",
    "Requires an onboarded disposable Clerk session and the provisioned Linux worker.",
  );
  test.use({ storageState: process.env.PLAYWRIGHT_AUTH_STATE });

  async function source(page: Page, value: string) {
    const editor = page.getByRole("textbox", { name: "C++ source code" });
    await editor.focus();
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.insertText(value);
  }

  test("terminal echo stays responsive without per-keystroke HTTP requests", async ({
    page,
  }) => {
    await page.goto("/playgrounds/new");
    await page.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await source(
      page,
      "#include <unistd.h>\n#include <termios.h>\nint main(){termios t;tcgetattr(0,&t);t.c_lflag &= ~(ICANON|ECHO);tcsetattr(0,TCSANOW,&t);write(1,\"READY \",6);char c;while(read(0,&c,1)==1&&c!='~')write(1,&c,1);}",
    );
    await page.getByRole("button", { name: "Run", exact: true }).click();
    await expect(
      page.getByRole("region", { name: "Execution", exact: true }),
    ).toContainText(/Running · \d+s remaining/);
    await expect(page.getByLabel("Execution terminal")).toContainText("READY");
    const postedInput: string[] = [];
    page.on("request", (request) => {
      if (
        request.method() === "POST" &&
        request.url().includes("/api/executions/") &&
        request.postDataJSON()?.type === "input"
      )
        postedInput.push(request.url());
    });
    await page.evaluate(() => {
      const input = document.querySelector<HTMLTextAreaElement>(
        'textarea[aria-label="Terminal input"]',
      );
      const rows = document.querySelector(".xterm-rows");

      if (!input || !rows) throw new Error("Terminal not ready");

      const samples: number[] = [];
      input.dataset.echoSamples = "[]";
      input.addEventListener("input", () => {
        const start = performance.now();
        const before = rows.textContent;
        const observer = new MutationObserver(() => {
          if (rows.textContent === before) return;

          samples.push(performance.now() - start);
          input.dataset.echoSamples = JSON.stringify(samples);
          observer.disconnect();
        });
        observer.observe(rows, {
          subtree: true,
          childList: true,
          characterData: true,
        });
      });
    });
    const terminal = page.getByRole("textbox", { name: "Terminal input" });
    await terminal.focus();

    for (const [index, char] of [..."abcde"].entries()) {
      await page.keyboard.type(char);
      await expect
        .poll(
          async () =>
            JSON.parse(
              (await terminal.getAttribute("data-echo-samples")) ?? "[]",
            ).length,
        )
        .toBe(index + 1);
    }

    const samples: number[] = JSON.parse(
      (await terminal.getAttribute("data-echo-samples")) ?? "[]",
    );
    expect(samples.sort((left, right) => left - right)[2]).toBeLessThan(100);
    expect(postedInput).toEqual([]);
    await page.keyboard.type("~");
    await expect(
      page.getByText("Finished successfully.", { exact: true }),
    ).toBeVisible();
  });

  for (const saved of [false, true]) {
    test(`run ${saved ? "saved" : "unsaved"} code, retain snapshot, and use terminal input`, async ({
      page,
    }) => {
      let id: string | undefined;
      const code =
        '#include <iostream>\n#include <string>\nint main(int n,char**v){std::string s;std::cout<<"Name? "<<std::flush;std::getline(std::cin,s);std::cout<<v[1]<<":"<<s<<std::endl;}';

      try {
        await page.goto("/dashboard");

        if (saved) {
          const created = await page.request.post("/api/playgrounds", {
            data: {
              request_id: crypto.randomUUID(),
              title: "Execution browser check",
              source: "int main(){}",
            },
          });
          expect(created.status()).toBe(201);
          id = (await created.json()).id;
          await page.goto(`/playgrounds/${id}/edit`);
        } else {
          await page.goto("/playgrounds/new");
          await page
            .getByLabel("Title", { exact: true })
            .fill("Unsaved execution check");
          await page
            .getByRole("button", { name: "Apply", exact: true })
            .click();
          await expect(page.getByRole("dialog")).toHaveCount(0);
        }

        await source(page, code);
        await page
          .getByRole("button", { name: "Arguments", exact: true })
          .click();
        // Nonempty pending input belongs to Run just as it belongs to Save.
        await page
          .getByRole("textbox", { name: "Add argument" })
          .fill("Ada Lovelace");
        await page.getByRole("button", { name: "Done", exact: true }).click();
        const accepted = page.waitForResponse(
          (response) =>
            response.url().endsWith("/api/executions") &&
            response.request().method() === "POST",
        );
        await page.getByRole("button", { name: "Run", exact: true }).click();
        expect((await accepted).status()).toBe(202);
        await expect(
          page.getByRole("region", { name: "Execution", exact: true }),
        ).toContainText(/Running · \d+s remaining/);
        await expect(
          page.getByRole("button", { name: "Run", exact: true }),
        ).toBeDisabled();
        await expect(
          page.getByRole("button", { name: "Save", exact: true }),
        ).toBeEnabled();

        if (!saved) {
          await page.getByRole("button", { name: "Save", exact: true }).click();
          await expect(page).toHaveURL(/\/playgrounds\/[^/]+\/edit$/);
          id = page.url().split("/").at(-2);
          await expect(
            page.getByRole("region", { name: "Execution", exact: true }),
          ).toContainText(/Running · \d+s remaining/);
        }
        await source(page, code + "\n// next run");
        await expect(
          page.getByText("Code or arguments changed since this run."),
        ).toBeVisible();

        if (saved) {
          expect(
            (await (await page.request.get(`/api/me/playgrounds/${id}`)).json())
              .source,
          ).toBe("int main(){}");
        }

        const terminal = page.getByRole("textbox", { name: "Terminal input" });
        await terminal.focus();
        await page.keyboard.type("Grace");
        await page.keyboard.press("Enter");
        await expect(
          page.getByText("Finished successfully.", { exact: true }),
        ).toBeVisible();
        await expect(page.getByLabel("Execution terminal")).toContainText(
          "Ada Lovelace:Grace",
        );
        await expect(
          page.getByRole("region", { name: "Documentation", exact: true }),
        ).toBeVisible();
      } finally {
        if (id) {
          const record = await (
            await page.request.get(`/api/me/playgrounds/${id}`)
          ).json();
          await page.request.delete(
            `/api/playgrounds/${id}?version=${record.version}`,
          );
        }
      }
    });
  }

  test("compiler failures preserve edits and Stop ends an interrupt-resistant program", async ({
    page,
  }) => {
    await page.goto("/playgrounds/new");
    await page
      .getByLabel("Title", { exact: true })
      .fill("Failure and Stop browser check");
    await page.getByRole("button", { name: "Apply", exact: true }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await source(page, "int main( {");
    await page.getByRole("button", { name: "Run", exact: true }).click();
    await expect(
      page.getByText("Compilation failed. Check the compiler diagnostics."),
    ).toBeVisible();
    await expect(
      page.getByLabel("Compiler diagnostics", { exact: true }),
    ).toContainText("error:");
    await source(
      page,
      "#include <csignal>\n#include <unistd.h>\nint main(){signal(SIGINT,SIG_IGN);for(;;)pause();}",
    );
    await page.getByRole("button", { name: "Run", exact: true }).click();
    await expect(
      page.getByRole("region", { name: "Execution", exact: true }),
    ).toContainText(/Running · \d+s remaining/);
    await page.getByRole("textbox", { name: "Terminal input" }).focus();
    await page.keyboard.press("Control+c");
    await expect(
      page.getByRole("button", { name: "Stop", exact: true }),
    ).toBeEnabled();
    let droppedStop = false;
    await page.route("**/api/executions/*", async (route) => {
      if (
        route.request().method() === "POST" &&
        route.request().postDataJSON()?.type === "stop" &&
        !droppedStop
      ) {
        droppedStop = true;
        await route.abort();

        return;
      }

      await route.continue();
    });
    await page.getByRole("button", { name: "Stop", exact: true }).click();
    await expect(
      page.getByText("Execution stopped.", { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Run", exact: true }),
    ).toBeEnabled();
    expect(droppedStop).toBe(true);
  });
});
