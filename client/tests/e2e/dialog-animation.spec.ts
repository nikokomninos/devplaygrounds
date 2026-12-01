import { expect, test } from "@playwright/test";

test.use({ browserName: "firefox", viewport: { width: 390, height: 844 } });

test("Firefox: opening a dialog fades in once without blinking", async ({
  page,
}) => {
  await page.goto("/");
  const open = page.getByRole("button", { name: "Open search", exact: true });

  for (let attempt = 0; attempt < 3; attempt += 1) {
    // Observe rendered frames: component tests cannot catch native animation resets.
    const samples = page.evaluate(async () => {
      const opacity: number[] = [];
      let transitionDuration = "";
      const started = performance.now();

      await new Promise<void>((resolve) => {
        function sample() {
          const dialog = document.querySelector('[role="dialog"]');

          if (dialog) {
            const style = getComputedStyle(dialog);
            opacity.push(Number(style.opacity));
            transitionDuration = style.transitionDuration;
          }

          if (performance.now() - started < 1000) requestAnimationFrame(sample);
          else resolve();
        }

        requestAnimationFrame(sample);
      });

      return { opacity, transitionDuration };
    });

    await open.click();
    const { opacity, transitionDuration } = await samples;

    // CSS transitions must not delay Motion's frame-by-frame opacity updates.
    expect(transitionDuration).toBe("0s");

    expect(opacity.some((value) => value > 0.8)).toBe(true);
    expect(
      opacity.some(
        (value, index) => index > 0 && opacity[index - 1] > 0.8 && value < 0.2,
      ),
      `Dialog opacity reset during opening: ${opacity.join(", ")}`,
    ).toBe(false);

    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  }
});
