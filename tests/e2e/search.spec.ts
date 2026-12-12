import { expect, test } from "@playwright/test";

const STRESS_POST_SLUG = "tools-for-managing-stress";
const STRESS_POST_TITLE = "管理压力和焦虑的工具 | Huberman Lab Essentials";
const SPRING_POST_SLUG = "spring-common-annotations";
const SPRING_POST_TITLE = "Spring 常用注解总结";
const FOMO_POST_SLUG = "my-fomo";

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
    expect(pagefindRequests).toHaveLength(0);

    await page.keyboard.press("ControlOrMeta+k");
    await expect(dialog).toBeVisible();
    await expect(input).toBeFocused();
    await expect
      .poll(() =>
        pagefindRequests.some((url) => url.includes("/pagefind/pagefind.js")),
      )
      .toBe(true);

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();

    await trigger.click();
    await expect(dialog).toBeVisible();
    await expect(input).toBeFocused();
    await page.locator("[data-search-close]").click();
    await expect(dialog).toBeHidden();

    await trigger.click();
    await expect(dialog).toBeVisible();
    await expect(dialog.locator("[data-search-quick-nav]")).toBeVisible();
    await page.mouse.click(5, 5);
    await expect(dialog).toBeHidden();

    await page.keyboard.press("/");
    await expect(dialog).toBeVisible();
    await expect(input).toBeFocused();
    await input.fill("生理性叹气");
    await expect(dialog.locator("[data-search-quick-nav]")).toBeHidden();
    await expect(
      dialog.locator(
        `a[data-search-result-link][href^="/posts/${STRESS_POST_SLUG}"]`,
      ),
    ).toBeVisible();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(new RegExp(`/posts/${STRESS_POST_SLUG}/?$`));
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
    await input.fill("生理性叹气");

    const postResult = dialog.locator(
      `a[data-search-result-link][href^="/posts/${STRESS_POST_SLUG}"]`,
    );
    await expect(postResult).toBeVisible();
    await expect(postResult.locator("[data-search-result-type]")).toHaveText(
      "文章",
    );
    await expect(postResult.locator("[data-search-result-title]")).toHaveText(
      STRESS_POST_TITLE,
    );

    const excerpt = postResult.locator("[data-search-result-excerpt]");
    await expect(excerpt).toBeVisible();
    await expect(excerpt.locator("mark").first()).toBeVisible();
    await expect(excerpt).toContainText("生理性叹气");

    await postResult.click();
    await expect(page).toHaveURL(new RegExp(`/posts/${STRESS_POST_SLUG}/?$`));
    await expect(page.locator("article h1")).toContainText(STRESS_POST_TITLE);
    await expect(page.locator("[data-search-dialog]")).toBeHidden();
  });

  test("searches technical post keywords from another route, displays 文章 badge and excerpt, and navigates to target post", async ({
    page,
  }) => {
    await page.goto("/archive");

    await page.locator("[data-search-trigger]").click();
    const dialog = page.locator("[data-search-dialog]");
    const input = page.locator("[data-search-input]");

    await expect(dialog).toBeVisible();
    await input.fill("Spring");

    const springResult = dialog.locator(
      `a[data-search-result-link][href^="/posts/${SPRING_POST_SLUG}"]`,
    );
    await expect(springResult).toBeVisible();
    await expect(springResult.locator("[data-search-result-type]")).toHaveText(
      "文章",
    );
    await expect(springResult.locator("[data-search-result-title]")).toHaveText(
      SPRING_POST_TITLE,
    );

    const excerpt = springResult.locator("[data-search-result-excerpt]");
    await expect(excerpt).toBeVisible();
    await expect(excerpt.locator("mark").first()).toBeVisible();

    await springResult.click();
    await expect(page).toHaveURL(new RegExp(`/posts/${SPRING_POST_SLUG}/?$`));
    await expect(page.locator("article h1")).toContainText(SPRING_POST_TITLE);
    await expect(page.locator("[data-search-dialog]")).toBeHidden();
  });

  test("supports English queries and shows empty state for unmatched keywords", async ({
    page,
  }) => {
    await page.goto("/");

    await page.keyboard.press("ControlOrMeta+k");
    const dialog = page.locator("[data-search-dialog]");
    const input = page.locator("[data-search-input]");
    const status = dialog.locator("[data-search-status]");

    await input.fill("FOMO");
    await expect(
      dialog.locator(
        `a[data-search-result-link][href^="/posts/${FOMO_POST_SLUG}"]`,
      ),
    ).toBeVisible();

    const unmatchedQuery = "不存在的关键词XYZ999";
    await input.fill(unmatchedQuery);
    await expect(status).toContainText(
      `未找到与「${unmatchedQuery}」相关的内容`,
    );
    await expect(dialog.locator("a[data-search-result-link]")).toHaveCount(0);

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

    await input.fill("生理性叹气");
    const postResult = dialog.locator(
      `a[data-search-result-link][href^="/posts/${STRESS_POST_SLUG}"]`,
    );
    await expect(postResult).toBeVisible();
    await expect(postResult.locator("[data-search-result-type]")).toHaveText(
      "文章",
    );

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    expect(pageErrors).toEqual([]);

    await context.close();
  });
});
