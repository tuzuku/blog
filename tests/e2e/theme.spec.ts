import { expect, test } from "@playwright/test";

const LIGHT_PAPER_RGB = "rgb(254, 254, 252)";
const DARK_CHARCOAL_RGB = "rgb(17, 17, 16)";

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

  test("uses the paper palette until the reader opts into dark mode", async ({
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
    expect(statesAtDomReady).toEqual([false]);

    const bodyBg = await page.evaluate(
      () => getComputedStyle(document.body).backgroundColor,
    );
    expect(bodyBg).toBe(LIGHT_PAPER_RGB);

    await context.close();
  });

  test("toggles theme manually and persists dark mode across reload and /archive navigation without flash", async ({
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

    // Navigate to /archive and verify persisted dark mode
    await page
      .locator('header nav[aria-label="主导航"] a[href="/archive/"]')
      .click();
    await expect(page).toHaveURL(/\/archive\/?$/);
    await expect(page.locator("main h1")).toContainText("归档");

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

  test("uses the compact brand and visible archive and about links on mobile", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 720 });
    await page.goto("/");
    const nav = page.getByRole("navigation", { name: "主导航" });
    await expect(nav.getByRole("link")).toHaveCount(2);
    await nav.getByText("关于").click();
    await expect(page).toHaveURL(/\/about\/$/);
    await expect(nav.getByText("关于")).toHaveAttribute("aria-current", "page");
    await page.getByRole("link", { name: "沿途，返回首页" }).click();
    await expect(page.locator("main h1")).toBeVisible();
    await expect(page).toHaveURL(/\/$/);
  });
});
