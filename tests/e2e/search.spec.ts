import { expect, test } from "@playwright/test";

const DEMO_POST_SLUG = "editorial-paper-writing";
const DEMO_POST_TITLE = "用温暖纸张风搭建纯静态中文技术博客";
const DRAFT_POST_TITLE = "草稿写作模板";

test.describe("Pagefind Chinese full-text search & Cmd/Ctrl + K modal", () => {
  test("opens via Cmd/Ctrl+K and header trigger, loads Pagefind lazily, and closes via ESC, close button, and backdrop", async ({
    page,
  }) => {
    const pagefindRequests: string[] = [];
    page.on("request", (request) => {
      if (request.url().includes("/pagefind/")) {
        pagefindRequests.push(request.url());
      }
    });

    await page.goto("/");

    const dialog = page.locator("[data-search-dialog]");
    const input = page.locator("[data-search-input]");
    const trigger = page.locator("[data-search-trigger]");

    await expect(dialog).toBeHidden();
    await expect(trigger).toBeVisible();
    // Pagefind assets are loaded lazily only when search is opened
    expect(pagefindRequests).toHaveLength(0);

    // Open with Cmd/Ctrl + K
    await page.keyboard.press("ControlOrMeta+k");
    await expect(dialog).toBeVisible();
    await expect(input).toBeFocused();
    await expect
      .poll(() =>
        pagefindRequests.some((url) => url.includes("/pagefind/pagefind.js")),
      )
      .toBe(true);

    // Close with ESC
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();

    // Open via header button and close via close button
    await trigger.click();
    await expect(dialog).toBeVisible();
    await expect(input).toBeFocused();
    await page.locator("[data-search-close]").click();
    await expect(dialog).toBeHidden();

    // Open via header button and close via backdrop click
    await trigger.click();
    await expect(dialog).toBeVisible();
    await page.mouse.click(5, 5);
    await expect(dialog).toBeHidden();
  });

  test("searches Chinese post keywords, displays 文章 badge and highlighted excerpt, and navigates to post detail", async ({
    page,
  }) => {
    await page.goto("/");

    await page.keyboard.press("ControlOrMeta+k");
    const dialog = page.locator("[data-search-dialog]");
    const input = page.locator("[data-search-input]");

    await expect(dialog).toBeVisible();
    await input.fill("温暖纸张");

    const postResult = dialog.locator(
      `a[data-search-result-link][href^="/posts/${DEMO_POST_SLUG}"]`,
    );
    await expect(postResult).toBeVisible();
    await expect(postResult.locator("[data-search-result-type]")).toHaveText(
      "文章",
    );
    await expect(postResult.locator("[data-search-result-title]")).toHaveText(
      DEMO_POST_TITLE,
    );

    const excerpt = postResult.locator("[data-search-result-excerpt]");
    await expect(excerpt).toBeVisible();
    await expect(excerpt.locator("mark").first()).toBeVisible();
    await expect(excerpt).toContainText("温暖");

    // Clicking result navigates to target post detail page
    await postResult.click();
    await expect(page).toHaveURL(new RegExp(`/posts/${DEMO_POST_SLUG}/?$`));
    await expect(page.locator("article h1")).toContainText(DEMO_POST_TITLE);
    await expect(page.locator("[data-search-dialog]")).toBeHidden();
  });

  test("searches Chinese memo keywords from another route, displays 动态 badge and excerpt, and navigates to /memos", async ({
    page,
  }) => {
    await page.goto("/about");

    await page.locator("[data-search-trigger]").click();
    const dialog = page.locator("[data-search-dialog]");
    const input = page.locator("[data-search-input]");

    await expect(dialog).toBeVisible();
    await input.fill("深模块");

    const memoResult = dialog.locator(
      'a[data-search-result-link][href^="/memos"]',
    );
    await expect(memoResult).toBeVisible();
    await expect(memoResult.locator("[data-search-result-type]")).toHaveText(
      "动态",
    );
    await expect(memoResult.locator("[data-search-result-title]")).toHaveText(
      "动态",
    );

    const excerpt = memoResult.locator("[data-search-result-excerpt]");
    await expect(excerpt).toBeVisible();
    await expect(excerpt.locator("mark").first()).toBeVisible();
    await expect(excerpt).toContainText("深模块");

    // Clicking result navigates to /memos timeline
    await memoResult.click();
    await expect(page).toHaveURL(/\/memos\/?$/);
    await expect(page.locator("main h1")).toHaveText("动态");
    await expect(page.locator("[data-search-dialog]")).toBeHidden();
  });

  test("supports cross-type English/Chinese queries and never returns draft posts", async ({
    page,
  }) => {
    await page.goto("/");

    await page.keyboard.press("ControlOrMeta+k");
    const dialog = page.locator("[data-search-dialog]");
    const input = page.locator("[data-search-input]");
    const status = dialog.locator("[data-search-status]");

    // English keyword matches both Post and Memos
    await input.fill("Astro");
    await expect(
      dialog.locator(
        `a[data-search-result-link][href^="/posts/${DEMO_POST_SLUG}"]`,
      ),
    ).toBeVisible();
    await expect(
      dialog.locator('a[data-search-result-link][href^="/memos"]'),
    ).toBeVisible();

    // Draft post title yields zero matches
    await input.fill(DRAFT_POST_TITLE);
    await expect(status).toContainText(
      `未找到与「${DRAFT_POST_TITLE}」相关的内容`,
    );
    await expect(dialog.locator("a[data-search-result-link]")).toHaveCount(0);

    // Pressing Escape closes the modal even when the search input has text
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  });

  test("works on mobile viewport in dark mode with zero runtime errors", async ({
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext({
      baseURL,
      viewport: { width: 375, height: 812 },
      colorScheme: "dark",
    });
    const page = await context.newPage();

    const pageErrors: string[] = [];
    page.on("pageerror", (error) => {
      pageErrors.push(error.message);
    });

    await page.goto("/");

    const trigger = page.locator("[data-search-trigger]");
    await expect(trigger).toBeVisible();
    await trigger.click();

    const dialog = page.locator("[data-search-dialog]");
    const input = page.locator("[data-search-input]");
    await expect(dialog).toBeVisible();

    await input.fill("纸质笔记");
    const memoResult = dialog.locator(
      'a[data-search-result-link][href^="/memos"]',
    );
    await expect(memoResult).toBeVisible();
    await expect(memoResult.locator("[data-search-result-type]")).toHaveText(
      "动态",
    );

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    expect(pageErrors).toEqual([]);

    await context.close();
  });
});
