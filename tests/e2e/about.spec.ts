import { expect, test } from "@playwright/test";

test.describe("About page 3D two-cat stage", () => {
  test("lazy-loads Three.js only on /about, mounts the interactive stage, supports controls & theme toggle, and survives soft navigation", async ({
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext({
      baseURL,
      colorScheme: "light",
      viewport: { width: 1280, height: 860 },
    });
    const page = await context.newPage();

    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    const threeChunkRequests: string[] = [];

    page.on("console", (msg) => {
      if (msg.type() === "error") {
        consoleErrors.push(msg.text());
      }
    });
    page.on("pageerror", (error) => {
      pageErrors.push(error.message);
    });
    page.on("request", (request) => {
      if (/stage|three/i.test(request.url()) && request.url().endsWith(".js")) {
        threeChunkRequests.push(request.url());
      }
    });

    // Homepage should NOT fetch the Three.js cat stage chunk
    await page.goto("/", { waitUntil: "networkidle" });
    expect(threeChunkRequests).toEqual([]);

    // Soft-navigate to /about via header nav
    await page
      .locator('header nav[aria-label="主导航"] a[href="/about"]')
      .click();
    await expect(page).toHaveURL(/\/about\/?$/);
    await expect(page.locator("main h1")).toHaveText("关于");

    const stage = page.locator("[data-cat-chase-stage]");
    await expect(stage).toBeVisible();
    await expect(stage).toHaveAttribute(
      "data-cat-stage-state",
      /^(ready|fallback)$/,
      { timeout: 10_000 },
    );

    const state = await stage.getAttribute("data-cat-stage-state");
    if (state === "ready") {
      const canvas = stage.locator("canvas");
      await expect(canvas).toBeVisible();
      const box = await canvas.boundingBox();
      expect(box?.width ?? 0).toBeGreaterThan(280);
      expect(box?.height ?? 0).toBeGreaterThan(260);

      // Click toolbar controls and verify live status & pause toggle
      await page.locator("[data-cat-duel]").click();
      await expect(page.locator("[data-cat-status]")).toContainText("猫猫拳");

      await page.locator("[data-cat-toss]").click();
      await expect(page.locator("[data-cat-status]")).toContainText("毛线球");

      const pauseBtn = page.locator("[data-cat-toggle-play]");
      await pauseBtn.click();
      await expect(pauseBtn).toHaveAttribute("aria-pressed", "true");
      await expect(pauseBtn).toHaveText("继续追打");

      await pauseBtn.click();
      await expect(pauseBtn).toHaveAttribute("aria-pressed", "false");
      await expect(pauseBtn).toHaveText("暂停");
    }

    // Switch theme to dark & back on /about
    await page.locator("[data-theme-toggle]").click();
    await expect(page.locator("html")).toHaveClass(/\bdark\b/);
    await page.locator("[data-theme-toggle]").click();
    await expect(page.locator("html")).not.toHaveClass(/\bdark\b/);

    // Soft-navigate away to /archive and back to /about to verify clean disposal & remount
    await page
      .locator('header nav[aria-label="主导航"] a[href="/archive"]')
      .click();
    await expect(page).toHaveURL(/\/archive\/?$/);

    await page
      .locator('header nav[aria-label="主导航"] a[href="/about"]')
      .click();
    await expect(page).toHaveURL(/\/about\/?$/);
    await expect(stage).toHaveAttribute(
      "data-cat-stage-state",
      /^(ready|fallback)$/,
      { timeout: 10_000 },
    );

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);

    await context.close();
  });
});
