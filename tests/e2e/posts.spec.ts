import { expect, test } from "@playwright/test";

const STRESS_POST_SLUG = "tools-for-managing-stress";
const STRESS_POST_TITLE = "管理压力和焦虑的工具 | Huberman Lab Essentials";

test.describe("Posts discovery, reading experience, and table of contents", () => {
  test("navigates from homepage latest posts to /archive and post detail", async ({
    page,
  }) => {
    await page.goto("/");

    const latestSection = page.locator(
      'section[aria-labelledby="latest-posts-heading"]',
    );
    await expect(latestSection).toBeVisible();
    await expect(latestSection).toContainText(STRESS_POST_TITLE);

    await page
      .locator('header nav[aria-label="主导航"] a[href="/archive"]')
      .click();
    await expect(page).toHaveURL(/\/archive\/?$/);
    await expect(page.locator("main h1")).toContainText("归档");
    await expect(page.locator("main")).toContainText(STRESS_POST_TITLE);

    await page
      .locator(`main a[href="/posts/${STRESS_POST_SLUG}"]`)
      .first()
      .click();
    await expect(page).toHaveURL(new RegExp(`/posts/${STRESS_POST_SLUG}/?$`));
    await expect(page.locator("article h1")).toContainText(STRESS_POST_TITLE);
    await expect(page.locator("article")).toContainText("2026-08-03");
  });

  test("highlights active desktop TOC item as user scrolls and jumps on click", async ({
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext({
      baseURL,
      viewport: { width: 1280, height: 800 },
    });
    const page = await context.newPage();

    await page.goto(`/posts/${STRESS_POST_SLUG}`);

    const desktopToc = page.locator("[data-toc-desktop]");
    const mobileToc = page.locator("[data-toc-mobile]");

    await expect(desktopToc).toBeVisible();
    await expect(mobileToc).toBeHidden();

    const firstLink = desktopToc.locator("a[data-toc-link]").first();
    await expect(firstLink).toHaveAttribute("aria-current", "location");

    await page.evaluate(() => {
      const heading = document.getElementById("压力的三种时间尺度");
      if (heading) {
        const y = heading.getBoundingClientRect().top + window.scrollY - 90;
        window.scrollTo(0, y);
      }
    });

    const middleTocLink = desktopToc.locator("a[data-toc-link]", {
      hasText: "压力的三种时间尺度",
    });
    await expect(middleTocLink).toHaveAttribute("aria-current", "location");
    await expect(firstLink).not.toHaveAttribute("aria-current", "location");

    const tocTopAfterScroll = await desktopToc.evaluate(
      (el) => el.getBoundingClientRect().top,
    );
    expect(tocTopAfterScroll).toBeGreaterThanOrEqual(40);
    expect(tocTopAfterScroll).toBeLessThan(260);

    await expect(page.locator("[data-reading-progress]")).toHaveAttribute(
      "data-active",
      "true",
    );
    await expect(page.locator("[data-back-to-top]")).toHaveAttribute(
      "data-visible",
      "true",
    );

    const sighTocLink = desktopToc.locator("a[data-toc-link]", {
      hasText: "生理性叹气",
    });
    await sighTocLink.click();
    await expect(sighTocLink).toHaveAttribute("aria-current", "location");

    await page.evaluate(() => {
      window.scrollTo(0, document.documentElement.scrollHeight);
    });
    const lastLink = desktopToc.locator("a[data-toc-link]").last();
    await expect(lastLink).toHaveAttribute("aria-current", "location");

    await context.close();
  });

  test("toggles collapsible mobile TOC at top of article and closes after selecting a heading", async ({
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext({
      baseURL,
      viewport: { width: 375, height: 812 },
    });
    const page = await context.newPage();

    await page.goto(`/posts/${STRESS_POST_SLUG}`);

    const desktopToc = page.locator("[data-toc-desktop]");
    const mobileToc = page.locator("details[data-toc-mobile]");

    await expect(desktopToc).toBeHidden();
    await expect(mobileToc).toBeVisible();
    await expect(mobileToc).not.toHaveAttribute("open", "");

    await mobileToc.locator("summary").click();
    await expect(mobileToc).toHaveAttribute("open", "");

    const targetLink = mobileToc.locator("a[data-toc-link]", {
      hasText: "压力的三种时间尺度",
    });
    await expect(targetLink).toBeVisible();

    await targetLink.click();
    await expect(mobileToc).not.toHaveAttribute("open", "");

    await context.close();
  });
});
