import { test, expect } from "@playwright/test";

test.use({
  browserName: "firefox",
  storageState: process.env.PLAYWRIGHT_AUTH_STATE,
});
test.skip(
  !process.env.PLAYWRIGHT_AUTH_STATE,
  "Provide a disposable development session.",
);
test.beforeEach(async ({ page }, info) => {
  await page.addInitScript(
    (theme) => localStorage.setItem("theme", theme),
    info.project.use.colorScheme ?? "light",
  );
});

test("Arguments transitions do not reset opacity", async ({ page }) => {
  await page.goto("/playgrounds/new");
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  const toggle = page.getByRole("button", { name: "Arguments", exact: true });
  // Capture rendered opacity: Firefox can reset native fades just before removal.
  for (let attempt = 0; attempt < 4; attempt++) {
    const samples = page.evaluate(async () => {
      const frames: { expanded: boolean; opacity: number; duration: string }[] =
        [];
      const start = performance.now();
      await new Promise<void>((resolve) => {
        function sample() {
          const button = document.querySelector(
            'button[aria-label="Arguments"]',
          );
          if (button) {
            const expanded = button.getAttribute("aria-expanded") === "true";
            const element = expanded
              ? document.getElementById("command-line-arguments")!
              : button.parentElement!;
            const style = getComputedStyle(element);
            frames.push({
              expanded,
              opacity: Number(style.opacity),
              duration: style.transitionDuration,
            });
          }
          if (performance.now() - start < 500) requestAnimationFrame(sample);
          else resolve();
        }
        requestAnimationFrame(sample);
      });
      return frames;
    });
    await toggle.click();
    const frames = await samples;

    const outgoing = attempt % 2 !== 0;
    const fading = frames.filter((frame) => frame.expanded === outgoing);
    expect(
      fading.some(
        (frame, index) =>
          index > 0 && fading[index - 1].opacity < 0.2 && frame.opacity > 0.8,
      ),
      "Outgoing Arguments control flashed back to opaque",
    ).toBe(false);
    expect(
      frames.some(
        (frame) => frame.expanded !== outgoing && frame.opacity > 0.8,
      ),
    ).toBe(true);
    const entering = frames.filter((frame) => frame.expanded !== outgoing);
    expect(
      entering.some(
        (frame, index) =>
          index > 0 && entering[index - 1].opacity > 0.8 && frame.opacity < 0.2,
      ),
    ).toBe(false);
    await expect(toggle).toHaveAttribute(
      "aria-expanded",
      attempt % 2 === 0 ? "true" : "false",
    );
    if (attempt === 0)
      await page
        .getByRole("textbox", { name: "Add argument" })
        .fill("preserved entry");
    if (attempt === 2)
      await expect(
        page.getByRole("textbox", { name: "Add argument" }),
      ).toHaveValue("preserved entry");
  }
});
