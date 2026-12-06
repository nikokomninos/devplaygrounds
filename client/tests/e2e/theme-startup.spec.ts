import { expect, test } from "@playwright/test";

interface ThemeFrame {
  theme: string | undefined;
  background: string;
}

declare global {
  interface Window {
    themeFrames: ThemeFrame[];
    themeFramesDone: boolean;
  }
}

test.use({ browserName: "firefox", viewport: { width: 1280, height: 800 } });

test("saved dark theme never paints the light page background", async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem("theme", "dark");
    window.themeFrames = [];
    window.themeFramesDone = false;
    window.addEventListener("load", () => {
      setTimeout(() => {
        window.themeFramesDone = true;
      }, 400);
    });

    function sample() {
      if (document.body) {
        window.themeFrames.push({
          theme: document.documentElement.dataset.theme,
          background: getComputedStyle(document.body).backgroundColor,
        });
      }

      if (!window.themeFramesDone) requestAnimationFrame(sample);
    }

    requestAnimationFrame(sample);
  });
  await page.goto("/");
  await page.waitForFunction(() => window.themeFramesDone);
  const frames = await page.evaluate(() =>
    window.themeFrames.filter((frame) => frame.theme === "dark"),
  );

  expect(frames.length).toBeGreaterThan(0);
  expect(
    frames.some((frame) => Number(frame.background.match(/\d+/)?.[0]) > 128),
    JSON.stringify(frames),
  ).toBe(false);
});

for (const reducedMotion of [false, true]) {
  test(`intentional theme switch ${reducedMotion ? "respects reduced motion" : "retains the page fade"}`, async ({
    page,
  }) => {
    await page.emulateMedia({
      reducedMotion: reducedMotion ? "reduce" : "no-preference",
    });
    await page.addInitScript(() => localStorage.setItem("theme", "dark"));
    await page.goto("/");
    await page
      .getByRole("button", { name: "Choose theme", exact: true })
      .click();
    const samples = page.evaluate(async () => {
      const colors: number[] = [];
      await new Promise<void>((resolve) => {
        const observer = new MutationObserver(() => {
          if (document.documentElement.dataset.theme !== "light") return;

          observer.disconnect();
          const start = performance.now();

          function sample() {
            colors.push(
              Number(
                getComputedStyle(document.body).backgroundColor.match(
                  /\d+/,
                )?.[0],
              ),
            );

            if (performance.now() - start < 600) requestAnimationFrame(sample);
            else resolve();
          }

          requestAnimationFrame(sample);
        });
        observer.observe(document.documentElement, {
          attributes: true,
          attributeFilter: ["data-theme"],
        });
      });

      return colors;
    });
    await page.getByRole("menuitem", { name: "Light", exact: true }).click();
    const colors = await samples;

    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    expect(
      colors.some((value) => value > 22 && value < 250),
      JSON.stringify(colors),
    ).toBe(!reducedMotion);
    expect(colors.at(-1)).toBe(250);
  });
}
