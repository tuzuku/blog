import { expect, test } from "@playwright/test";

const LIGHT_PAPER_RGB = "rgb(250, 249, 246)";
const DARK_CHARCOAL_RGB = "rgb(22, 22, 21)";

test.describe("Editorial Paper theme & responsive shell", () => {
  test("defaults to light mode when system prefers light", async ({
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext({ baseURL, colorScheme: "light" });
    const page = await context.newPage();

    await page.goto("/");

    const isDark = await page.evaluate(() =>
      document.documentElement.classList.contains("dark"),
    );
    expect(isDark).toBe(false);

    const bodyBg = await page.evaluate(
      () => getComputedStyle(document.body).backgroundColor,
    );
    expect(bodyBg).toBe(LIGHT_PAPER_RGB);

    await context.close();
  });

  test("defaults to dark mode when system prefers dark without light flash", async ({
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext({ baseURL, colorScheme: "dark" });
    const page = await context.newPage();

    await page.addInitScript(() => {
      const states: boolean[] = [];
      window.addEventListener("DOMContentLoaded", () => {
        states.push(document.documentElement.classList.contains("dark"));
      });
      (
        window as unknown as { __darkStatesAtDomReady?: boolean[] }
      ).__darkStatesAtDomReady = states;
    });

    await page.goto("/");

    const statesAtDomReady = await page.evaluate(
      () =>
        (window as unknown as { __darkStatesAtDomReady?: boolean[] })
          .__darkStatesAtDomReady ?? [],
    );
    expect(statesAtDomReady).toEqual([true]);

    const bodyBg = await page.evaluate(
      () => getComputedStyle(document.body).backgroundColor,
    );
    expect(bodyBg).toBe(DARK_CHARCOAL_RGB);

    await context.close();
  });

  test("toggles theme manually and persists dark mode across reload and /about navigation without flash", async ({
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext({ baseURL, colorScheme: "light" });
    const page = await context.newPage();

    await page.goto("/");
    await expect(page.locator("[data-theme-toggle]")).toHaveAttribute(
      "aria-pressed",
      "false",
    );

    // Toggle to dark mode
    await page.locator("[data-theme-toggle]").click();

    await expect(page.locator("html")).toHaveClass(/\bdark\b/);
    await expect(page.locator("[data-theme-toggle]")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(await page.evaluate(() => localStorage.getItem("theme"))).toBe(
      "dark",
    );
    expect(
      await page.evaluate(
        () => getComputedStyle(document.body).backgroundColor,
      ),
    ).toBe(DARK_CHARCOAL_RGB);

    // Track early DOM state across subsequent reload & navigation to ensure no FOUC
    await page.addInitScript(() => {
      const observations: { event: string; dark: boolean }[] = [];
      document.addEventListener("DOMContentLoaded", () => {
        observations.push({
          event: "DOMContentLoaded",
          dark: document.documentElement.classList.contains("dark"),
        });
      });
      (
        window as unknown as {
          __themeObservations?: { event: string; dark: boolean }[];
        }
      ).__themeObservations = observations;
    });

    // Reload and verify dark mode persists immediately
    await page.reload();

    const reloadObservations = await page.evaluate(
      () =>
        (
          window as unknown as {
            __themeObservations?: { event: string; dark: boolean }[];
          }
        ).__themeObservations ?? [],
    );
    expect(reloadObservations).toEqual([
      { event: "DOMContentLoaded", dark: true },
    ]);
    expect(
      await page.evaluate(
        () => getComputedStyle(document.body).backgroundColor,
      ),
    ).toBe(DARK_CHARCOAL_RGB);

    // Navigate to /about and verify persisted dark mode + Markdown content
    await page
      .locator('header nav[aria-label="主导航"] a[href="/about"]')
      .click();
    await expect(page).toHaveURL(/\/about\/?$/);
    await expect(page.locator("main h1")).toContainText("关于");

    const aboutObservations = await page.evaluate(
      () =>
        (
          window as unknown as {
            __themeObservations?: { event: string; dark: boolean }[];
          }
        ).__themeObservations ?? [],
    );
    expect(aboutObservations).toEqual([
      { event: "DOMContentLoaded", dark: true },
    ]);
    expect(
      await page.evaluate(
        () => getComputedStyle(document.body).backgroundColor,
      ),
    ).toBe(DARK_CHARCOAL_RGB);

    // Toggle back to light mode and verify persistence across reload
    await page.locator("[data-theme-toggle]").click();
    await expect(page.locator("html")).not.toHaveClass(/\bdark\b/);
    expect(await page.evaluate(() => localStorage.getItem("theme"))).toBe(
      "light",
    );

    await page.reload();
    expect(
      await page.evaluate(() =>
        document.documentElement.classList.contains("dark"),
      ),
    ).toBe(false);
    expect(
      await page.evaluate(
        () => getComputedStyle(document.body).backgroundColor,
      ),
    ).toBe(LIGHT_PAPER_RGB);

    await context.close();
  });

  test("opens mobile navigation menu on small screens and navigates to /about", async ({
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext({
      baseURL,
      viewport: { width: 375, height: 812 },
    });
    const page = await context.newPage();

    await page.goto("/");

    const menuToggle = page.locator("[data-mobile-menu-toggle]");
    const mobileNav = page.locator("#mobile-nav");

    await expect(menuToggle).toBeVisible();
    await expect(menuToggle).toHaveAttribute("aria-expanded", "false");
    await expect(mobileNav).toBeHidden();

    await menuToggle.click();

    await expect(menuToggle).toHaveAttribute("aria-expanded", "true");
    await expect(mobileNav).toBeVisible();

    await mobileNav.locator('a[href="/about"]').click();
    await expect(page).toHaveURL(/\/about\/?$/);
    await expect(page.locator("main h1")).toContainText("关于");

    await context.close();
  });
});
