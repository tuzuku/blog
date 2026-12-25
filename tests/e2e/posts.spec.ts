import { expect, test } from "@playwright/test";
import {
  escapeRegex,
  loadPublishedPosts,
  readBuiltPostTocAnchors,
} from "../helpers/published-posts";

const publishedPosts = loadPublishedPosts();
const primaryPost = publishedPosts[0];
const tocPost =
  publishedPosts.find((post) => readBuiltPostTocAnchors(post).length >= 3) ??
  publishedPosts.find((post) => readBuiltPostTocAnchors(post).length >= 2);

test.describe("Posts discovery, reading experience, and table of contents", () => {
  test("navigates from homepage latest posts to /archive and post detail", async ({
    page,
  }) => {
    test.skip(!primaryPost, "No published posts available");
    if (!primaryPost) return;

    await page.goto("/");

    const latestSection = page.locator(
      'section[aria-labelledby="latest-posts-heading"]',
    );
    await expect(latestSection).toBeVisible();
    await expect(latestSection).toContainText(primaryPost.data.title);

    await page
      .locator('header nav[aria-label="主导航"] a[href="/archive"]')
      .click();
    await expect(page).toHaveURL(/\/archive\/?$/);
    await expect(page.locator("main h1")).toContainText("归档");
    await expect(page.locator("main")).toContainText(primaryPost.data.title);

    await page.locator(`main a[href="${primaryPost.url}"]`).first().click();
    await expect(page).toHaveURL(
      new RegExp(`${escapeRegex(primaryPost.url)}/?$`),
    );
    await expect(page.locator("article h1")).toContainText(
      primaryPost.data.title,
    );
    await expect(page.locator("article")).toContainText(
      primaryPost.formattedPubDate,
    );
  });

  test("highlights active desktop TOC item as user scrolls and jumps on click", async ({
    browser,
    baseURL,
  }) => {
    test.skip(!tocPost, "No published post with multi-section TOC available");
    if (!tocPost) return;

    const context = await browser.newContext({
      baseURL,
      viewport: { width: 1280, height: 800 },
    });
    const page = await context.newPage();

    await page.goto(tocPost.url);

    const desktopToc = page.locator("[data-toc-desktop]");
    const mobileToc = page.locator("[data-toc-mobile]");

    await expect(desktopToc).toBeVisible();
    await expect(mobileToc).toBeHidden();

    const tocLinks = desktopToc.locator("a[data-toc-link]");
    const linkCount = await tocLinks.count();
    expect(linkCount).toBeGreaterThanOrEqual(2);

    const firstLink = tocLinks.first();
    await expect(firstLink).toHaveAttribute("aria-current", "location");

    const midIndex = Math.max(1, Math.floor(linkCount / 2));
    const middleTocLink = tocLinks.nth(midIndex);
    const middleHref = (await middleTocLink.getAttribute("href")) ?? "";
    const middleId = decodeURIComponent(middleHref.replace(/^#/, ""));

    await page.evaluate((targetId) => {
      const heading = document.getElementById(targetId);
      if (heading) {
        const y = heading.getBoundingClientRect().top + window.scrollY - 90;
        window.scrollTo(0, y);
      }
    }, middleId);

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

    const jumpIndex = linkCount >= 3 ? Math.min(2, linkCount - 1) : 1;
    const jumpTocLink = tocLinks.nth(jumpIndex);
    await jumpTocLink.click();
    await expect(jumpTocLink).toHaveAttribute("aria-current", "location");

    await page.evaluate(() => {
      window.scrollTo(0, document.documentElement.scrollHeight);
    });
    const lastLink = tocLinks.last();
    await expect(lastLink).toHaveAttribute("aria-current", "location");
    await expect(page.locator("[data-back-to-top]")).toHaveAttribute(
      "data-visible",
      "true",
    );

    await context.close();
  });

  test("toggles collapsible mobile TOC at top of article and closes after selecting a heading", async ({
    browser,
    baseURL,
  }) => {
    test.skip(!tocPost, "No published post with multi-section TOC available");
    if (!tocPost) return;

    const context = await browser.newContext({
      baseURL,
      viewport: { width: 375, height: 812 },
    });
    const page = await context.newPage();

    await page.goto(tocPost.url);

    const desktopToc = page.locator("[data-toc-desktop]");
    const mobileToc = page.locator("details[data-toc-mobile]");

    await expect(desktopToc).toBeHidden();
    await expect(mobileToc).toBeVisible();
    await expect(mobileToc).not.toHaveAttribute("open", "");

    await mobileToc.locator("summary").click();
    await expect(mobileToc).toHaveAttribute("open", "");

    const targetLink = mobileToc.locator("a[data-toc-link]").nth(1);
    await expect(targetLink).toBeVisible();

    await targetLink.click();
    await expect(mobileToc).not.toHaveAttribute("open", "");

    await context.close();
  });

  test("moves keyboard focus to mobile TOC and to the start of the main content", async ({
    page,
  }) => {
    test.skip(!tocPost, "No published post with multi-section TOC available");
    if (!tocPost) return;

    await page.setViewportSize({ width: 375, height: 812 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(tocPost.url);

    const toc = page.locator("[data-toc-mobile]");
    const controls = page.locator("[data-floating-controls]");
    const tocButton = page.getByRole("button", { name: "打开文章目录" });
    await expect(controls).toHaveAttribute("inert", "");
    expect(
      await tocButton.evaluate((button: HTMLButtonElement) => {
        button.focus();
        return document.activeElement === button;
      }),
    ).toBe(false);
    await page.evaluate(() =>
      window.scrollTo(0, document.documentElement.scrollHeight),
    );
    await expect(controls).not.toHaveAttribute("inert", "");
    await tocButton.focus();
    await page.keyboard.press("Enter");
    await expect(toc.locator("summary")).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(toc.getByRole("link").first()).toBeFocused();

    await page.evaluate(() =>
      window.scrollTo(0, document.documentElement.scrollHeight),
    );
    await expect(controls).not.toHaveAttribute("inert", "");
    const topButton = page.getByRole("button", { name: "返回页面顶部" });
    await topButton.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("main")).toBeFocused();
    await expect(controls).toHaveAttribute("inert", "");
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  });
});
