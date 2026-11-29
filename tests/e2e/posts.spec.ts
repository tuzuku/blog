import { expect, test } from "@playwright/test";

const DEMO_POST_SLUG = "editorial-paper-writing";
const DEMO_POST_TITLE = "用温暖纸张风搭建纯静态中文技术博客";

test.describe("Posts discovery, reading experience, and table of contents", () => {
  test("navigates from homepage latest posts to /posts list and post detail with optimized image", async ({
    page,
  }) => {
    await page.goto("/");

    const latestSection = page.locator(
      'section[aria-labelledby="latest-posts-heading"]',
    );
    await expect(latestSection).toBeVisible();
    await expect(latestSection).toContainText(DEMO_POST_TITLE);
    await expect(latestSection).toContainText("置顶");

    // Navigate to /posts via 查看全部
    await latestSection.locator('a[href="/posts"]').click();
    await expect(page).toHaveURL(/\/posts\/?$/);
    await expect(page.locator("main h1")).toContainText("文章");
    await expect(page.locator("main")).toContainText(DEMO_POST_TITLE);

    // Navigate into demo post detail page
    await page
      .locator(`main a[href="/posts/${DEMO_POST_SLUG}"]`)
      .first()
      .click();
    await expect(page).toHaveURL(new RegExp(`/posts/${DEMO_POST_SLUG}/?$`));
    await expect(page.locator("article h1")).toContainText(DEMO_POST_TITLE);
    await expect(page.locator("article")).toContainText("2026-03-15");
    await expect(page.locator("article")).toContainText("2026-03-20");

    // Verify local co-located Astro-optimized image actually loaded
    const articleImage = page.locator("article .prose img").first();
    await articleImage.scrollIntoViewIfNeeded();
    await expect(articleImage).toBeVisible();
    await expect(articleImage).toHaveAttribute("src", /^\/_astro\//);
    await expect
      .poll(() =>
        articleImage.evaluate(
          (img: HTMLImageElement) => img.complete && img.naturalWidth > 0,
        ),
      )
      .toBe(true);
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

    await page.goto(`/posts/${DEMO_POST_SLUG}`);

    const desktopToc = page.locator("[data-toc-desktop]");
    const mobileToc = page.locator("[data-toc-mobile]");

    await expect(desktopToc).toBeVisible();
    await expect(mobileToc).toBeHidden();

    // First heading is initially active
    const firstLink = desktopToc.locator("a[data-toc-link]").first();
    await expect(firstLink).toHaveAttribute("aria-current", "location");

    // Scroll down to a middle section and verify scroll-spy updates active item
    await page.evaluate(() => {
      const heading = document.getElementById("稳定永久链接与内容约束");
      if (heading) {
        const y = heading.getBoundingClientRect().top + window.scrollY - 90;
        window.scrollTo(0, y);
      }
    });

    const middleTocLink = desktopToc.locator("a[data-toc-link]", {
      hasText: "稳定永久链接与内容约束",
    });
    await expect(middleTocLink).toHaveAttribute("aria-current", "location");
    await expect(firstLink).not.toHaveAttribute("aria-current", "location");

    // Clicking a TOC link scrolls to that section and activates it
    const storageTocLink = desktopToc.locator("a[data-toc-link]", {
      hasText: "本地图片同仓托管",
    });
    await storageTocLink.click();
    await expect(storageTocLink).toHaveAttribute("aria-current", "location");

    // Scrolling to the bottom activates the final section in TOC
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

    await page.goto(`/posts/${DEMO_POST_SLUG}`);

    const desktopToc = page.locator("[data-toc-desktop]");
    const mobileToc = page.locator("details[data-toc-mobile]");

    await expect(desktopToc).toBeHidden();
    await expect(mobileToc).toBeVisible();
    await expect(mobileToc).not.toHaveAttribute("open", "");

    // Expand mobile TOC
    await mobileToc.locator("summary").click();
    await expect(mobileToc).toHaveAttribute("open", "");

    const targetLink = mobileToc.locator("a[data-toc-link]", {
      hasText: "本地图片同仓托管",
    });
    await expect(targetLink).toBeVisible();

    // Selecting a heading navigates and collapses the drawer
    await targetLink.click();
    await expect(mobileToc).not.toHaveAttribute("open", "");

    await context.close();
  });
});
