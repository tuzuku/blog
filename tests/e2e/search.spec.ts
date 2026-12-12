import { expect, test } from "@playwright/test";
import {
  escapeRegex,
  loadPublishedPosts,
  pickSearchQueryForPost,
} from "../helpers/published-posts";

const publishedPosts = loadPublishedPosts();
const primaryPost = publishedPosts[0];
const primaryQuery = primaryPost
  ? (pickSearchQueryForPost(primaryPost, "cjk") ??
    pickSearchQueryForPost(primaryPost, "any"))
  : null;

const secondaryPost = publishedPosts[1] ?? primaryPost;
const secondaryQuery = secondaryPost
  ? pickSearchQueryForPost(secondaryPost, "any")
  : null;

const latinPost = publishedPosts.find(
  (post) => pickSearchQueryForPost(post, "latin") !== null,
);
const latinQuery = latinPost
  ? pickSearchQueryForPost(latinPost, "latin")
  : null;

test.describe("Pagefind Chinese full-text search & Cmd/Ctrl + K modal", () => {
  test("opens via Cmd/Ctrl+K and header trigger, loads Pagefind lazily, and closes via ESC, close button, and backdrop", async ({
    page,
  }) => {
    test.skip(!primaryPost || !primaryQuery, "No searchable post available");
    if (!primaryPost || !primaryQuery) return;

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
    await input.fill(primaryQuery);
    await expect(dialog.locator("[data-search-quick-nav]")).toBeHidden();
    await expect(
      dialog.locator(`a[data-search-result-link][href^="${primaryPost.url}"]`),
    ).toBeVisible();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/posts\/[^/]+\/?$/);
    await expect(dialog).toBeHidden();
  });

  test("searches Chinese post keywords, displays 文章 badge and highlighted excerpt, and navigates to post detail", async ({
    page,
  }) => {
    test.skip(!primaryPost || !primaryQuery, "No searchable post available");
    if (!primaryPost || !primaryQuery) return;

    await page.goto("/");

    await page.keyboard.press("ControlOrMeta+k");
    const dialog = page.locator("[data-search-dialog]");
    const input = page.locator("[data-search-input]");

    await expect(dialog).toBeVisible();
    await input.fill(primaryQuery);

    const postResult = dialog.locator(
      `a[data-search-result-link][href^="${primaryPost.url}"]`,
    );
    await expect(postResult).toBeVisible();
    await expect(postResult.locator("[data-search-result-type]")).toHaveText(
      "文章",
    );
    await expect(postResult.locator("[data-search-result-title]")).toHaveText(
      primaryPost.data.title,
    );

    const excerpt = postResult.locator("[data-search-result-excerpt]");
    await expect(excerpt).toBeVisible();
    await expect(excerpt.locator("mark").first()).toBeVisible();

    await postResult.click();
    await expect(page).toHaveURL(
      new RegExp(`${escapeRegex(primaryPost.url)}/?$`),
    );
    await expect(page.locator("article h1")).toContainText(
      primaryPost.data.title,
    );
    await expect(page.locator("[data-search-dialog]")).toBeHidden();
  });

  test("searches from /archive, displays 文章 badge and excerpt, and navigates to target post", async ({
    page,
  }) => {
    test.skip(
      !secondaryPost || !secondaryQuery,
      "No searchable post available",
    );
    if (!secondaryPost || !secondaryQuery) return;

    await page.goto("/archive");

    await page.locator("[data-search-trigger]").click();
    const dialog = page.locator("[data-search-dialog]");
    const input = page.locator("[data-search-input]");

    await expect(dialog).toBeVisible();
    await input.fill(secondaryQuery);

    const targetResult = dialog.locator(
      `a[data-search-result-link][href^="${secondaryPost.url}"]`,
    );
    await expect(targetResult).toBeVisible();
    await expect(targetResult.locator("[data-search-result-type]")).toHaveText(
      "文章",
    );
    await expect(targetResult.locator("[data-search-result-title]")).toHaveText(
      secondaryPost.data.title,
    );

    const excerpt = targetResult.locator("[data-search-result-excerpt]");
    await expect(excerpt).toBeVisible();
    await expect(excerpt.locator("mark").first()).toBeVisible();

    await targetResult.click();
    await expect(page).toHaveURL(
      new RegExp(`${escapeRegex(secondaryPost.url)}/?$`),
    );
    await expect(page.locator("article h1")).toContainText(
      secondaryPost.data.title,
    );
    await expect(page.locator("[data-search-dialog]")).toBeHidden();
  });

  test("supports Latin queries and shows empty state for unmatched keywords", async ({
    page,
  }) => {
    await page.goto("/");

    await page.keyboard.press("ControlOrMeta+k");
    const dialog = page.locator("[data-search-dialog]");
    const input = page.locator("[data-search-input]");
    const status = dialog.locator("[data-search-status]");

    if (latinPost && latinQuery) {
      await input.fill(latinQuery);
      await expect(
        dialog.locator(`a[data-search-result-link][href^="${latinPost.url}"]`),
      ).toBeVisible();
    }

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
    test.skip(!primaryPost || !primaryQuery, "No searchable post available");
    if (!primaryPost || !primaryQuery) return;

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

    await input.fill(primaryQuery);
    const postResult = dialog.locator(
      `a[data-search-result-link][href^="${primaryPost.url}"]`,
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
