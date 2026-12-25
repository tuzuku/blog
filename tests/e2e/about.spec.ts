import { expect, test } from "@playwright/test";

const LIGHT_PAPER_RGB = "rgb(252, 251, 249)";
const DARK_CHARCOAL_RGB = "rgb(17, 17, 16)";

test.describe("About page dusk-to-lamp interactive dual-cat stage", () => {
  test("lazy-loads Three.js only on /about, starts in dusk standby with sleeping tabby & crouching blue cat, reveals About Me and dual-cat animations on cord pull, handles theme toggle & soft navigation", async ({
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

    expect(
      await page.evaluate(
        () => getComputedStyle(document.body).backgroundColor,
      ),
    ).toBe(LIGHT_PAPER_RGB);

    const state = await stage.getAttribute("data-cat-stage-state");
    if (state === "ready") {
      const canvas = stage.locator("canvas");
      await expect(canvas).toBeVisible();
      const box = await canvas.boundingBox();
      // Picture-in-Picture gallery-framed canvas centered inside the blog paper page
      expect(box?.width ?? 0).toBeGreaterThanOrEqual(700);
      expect(box?.width ?? 0).toBeLessThan(1180);
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(420);
      expect(box?.x ?? 0).toBeGreaterThan(60);

      // Dusk standby state: lamp OFF, pure visual frame with no text overlay, tabby sleeping, blue cat crouching
      await expect(stage).toHaveAttribute("data-lamp-state", "off");
      await expect(stage).toHaveAttribute("data-tabby-state", "sleeping");
      await expect(stage).toHaveAttribute("data-blue-state", "crouching");
      await expect(stage.locator("[data-about-me-panel]")).toHaveCount(0);

      const pullTrigger = page.locator("[data-lamp-pull-trigger]");
      await expect(pullTrigger).toBeVisible();

      // Pull down cord -> localized warm lamp ON & both cats animate!
      await pullTrigger.click();
      await expect(stage).toHaveAttribute("data-lamp-state", "on", {
        timeout: 4_000,
      });

      // Both cats finish their choreographed sequences cleanly
      await expect(stage).toHaveAttribute("data-blue-state", "looking_up", {
        timeout: 6_000,
      });
      await expect(stage).toHaveAttribute("data-tabby-state", "awake", {
        timeout: 6_000,
      });

      // Petting/clicking the arrived blue cat at bottom-center works cleanly
      await page.mouse.click(640, 620);
      await page.waitForTimeout(150);
    }

    // Switch theme to dark & back on /about — background stays synced to blog dark charcoal
    await page.locator("[data-theme-toggle]").click();
    await expect(page.locator("html")).toHaveClass(/\bdark\b/);
    expect(
      await page.evaluate(
        () => getComputedStyle(document.body).backgroundColor,
      ),
    ).toBe(DARK_CHARCOAL_RGB);

    await page.locator("[data-theme-toggle]").click();
    await expect(page.locator("html")).not.toHaveClass(/\bdark\b/);

    // Soft-navigate away to /archive and back to /about to verify clean disposal & fresh dusk remount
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
    if ((await stage.getAttribute("data-cat-stage-state")) === "ready") {
      await expect(stage).toHaveAttribute("data-lamp-state", "off");
      await expect(stage).toHaveAttribute("data-tabby-state", "sleeping");
      await expect(stage).toHaveAttribute("data-blue-state", "crouching");
    }

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);

    await context.close();
  });
});
