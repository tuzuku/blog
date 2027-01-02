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

    const latestSection = page.locator("article.latest");
    await expect(latestSection).toBeVisible();
    await expect(latestSection).toContainText(primaryPost.data.title);

    await page
      .locator('header nav[aria-label="主导航"] a[href="/archive/"]')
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
        const y = heading.getBoundingClientRect().top + window.scrollY - 75;
        window.scrollTo(0, y);
      }
    }, middleId);

    await expect(middleTocLink).toHaveAttribute("aria-current", "location");
    await expect(firstLink).not.toHaveAttribute("aria-current", "location");

    const tocTopAfterScroll = await desktopToc.evaluate(
      (el) => el.getBoundingClientRect().top,
    );
    expect(tocTopAfterScroll).toBeCloseTo(32, 0);
    const jumpIndex = linkCount >= 3 ? Math.min(2, linkCount - 1) : 1;
    const jumpTocLink = tocLinks.nth(jumpIndex);
    await jumpTocLink.click();
    await expect(jumpTocLink).toHaveAttribute("aria-current", "location");

    await page.evaluate(() => {
      window.scrollTo(0, document.documentElement.scrollHeight);
    });
    const lastLink = tocLinks.last();
    await expect(lastLink).toHaveAttribute("aria-current", "location");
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

  test("a keyboard jump focuses the heading and survives refresh without scroll history entries", async ({
    page,
  }) => {
    test.skip(!tocPost, "No published post with multi-section TOC available");
    if (!tocPost) return;
    await page.setViewportSize({ width: 390, height: 650 });
    await page.goto(tocPost.url);
    const toc = page.locator("[data-toc-mobile]");
    await toc.locator("summary").focus();
    await page.keyboard.press("Space");
    await page.keyboard.press("Tab");
    await expect(toc.getByRole("link").first()).toBeFocused();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");
    await expect(toc).not.toHaveAttribute("open", "");
    const target = page.locator(".prose h2").nth(1);
    await expect(target).toBeFocused();
    const id = await target.getAttribute("id");
    expect(decodeURIComponent(new URL(page.url()).hash)).toBe(`#${id}`);
    await page.reload();
    await expect(target).toBeFocused();
    await expect
      .poll(() => target.evaluate((el) => el.getBoundingClientRect().top))
      .toBeCloseTo(24, 0);
    const length = await page.evaluate(() => history.length);
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await expect(toc.locator("a").last()).toHaveAttribute(
      "aria-current",
      "location",
    );
    expect(await page.evaluate(() => history.length)).toBe(length);
  });
});
