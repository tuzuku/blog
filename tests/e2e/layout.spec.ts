import { expect, test } from "@playwright/test";
import {
  loadPublishedPosts,
  readBuiltPostTocAnchors,
} from "../helpers/published-posts";

const posts = loadPublishedPosts();
const longPost = posts.find(
  (post) => post.hasFencedCode && readBuiltPostTocAnchors(post).length >= 2,
);
const viewports = [
  // viewport width, homepage width, article text width
  [1440, 840, 672],
  [960, 840, 672],
  [959, 840, 672],
  [768, 704, 672],
  [640, 576, 576],
  [639, 591, 591],
  [390, 342, 342],
  [360, 312, 312],
  [359, 327, 327],
  [320, 288, 288],
] as const;

test("keeps the index and header aligned at each breakpoint", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator("h1")).toHaveCount(1);
  const nav = page.getByRole("navigation", { name: "主导航" });
  for (const [width, outer] of viewports) {
    await page.setViewportSize({ width, height: 844 });
    await expect(page.locator("[data-site-header]")).toHaveCSS(
      "width",
      `${outer}px`,
    );
    await expect(page.locator("main")).toHaveCSS("width", `${outer}px`);
    await expect(nav.getByRole("link")).toHaveCount(width < 640 ? 2 : 3);
    await expect(page.locator("h1")).toHaveCSS(
      "font-size",
      width < 640 ? "28px" : "36px",
    );
    if (posts.length < 2) continue;
    const year = await page.locator(".year-index h2").first().boundingBox();
    const row = await page.locator(".year-index li a").first().boundingBox();
    if (year && row) {
      expect(row.x - year.x).toBe(width < 640 ? 0 : 120);
      expect(row.height).toBeGreaterThanOrEqual(44);
      if (width < 640)
        expect(row.y).toBeGreaterThanOrEqual(year.y + year.height);
    }
  }
});

test("article has one visible TOC and scrolls long lines within code only", async ({
  page,
}) => {
  test.skip(!longPost, "No long technical article");
  if (!longPost) return;
  await page.goto(longPost.url);
  const desktop = page.locator("[data-toc-desktop]");
  const mobile = page.locator("[data-toc-mobile]");
  const code = page.locator("[data-code-block]").first();
  await expect(page.locator("header nav [aria-current]")).toHaveCount(0);
  await expect(page.locator("h1")).toHaveCount(1);
  for (const [width, outer, body] of viewports) {
    await page.setViewportSize({ width, height: 900 });
    const wide = width >= 960;
    await expect(page.locator("[data-site-header]")).toHaveCSS(
      "width",
      `${wide ? outer : body}px`,
    );
    await expect(page.locator(".prose")).toHaveCSS("width", `${body}px`);
    await expect(page.locator(".prose")).toHaveCSS(
      "line-height",
      width < 640 ? "28px" : "32px",
    );
    await expect(desktop).toBeVisible({ visible: wide });
    await expect(mobile).toBeVisible({ visible: !wide });
    if (wide) {
      const toc = await desktop.boundingBox();
      const title = await page.locator("h1").boundingBox();
      expect(toc?.x).toBe((width - outer) / 2 + 712);
      expect(toc?.width).toBe(128);
      expect(toc?.y).toBe(title?.y);
    } else {
      expect(
        (await mobile.locator("summary").boundingBox())?.height,
      ).toBeGreaterThanOrEqual(44);
    }
    await expect(code).toHaveCSS("background-color", "rgb(246, 246, 245)");
    await expect(code).toHaveCSS("padding-left", width < 640 ? "12px" : "16px");
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
  }

  // Stress the smallest viewport with enlarged text and a long unbroken line.
  await page.addStyleTag({ content: "html {font-size: 200%}" });
  await expect(page.locator(".brand span")).toBeHidden();
  const pre = code.locator("pre");
  const button = code.getByRole("button", { name: "复制代码" });
  const before = await button.boundingBox();
  const scroll = await pre.evaluate((el) => {
    el.scrollLeft = el.scrollWidth;
    return el.scrollLeft;
  });
  expect(scroll).toBeGreaterThan(0);
  expect(await button.boundingBox()).toEqual(before);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
});

test("returning to a scrolled index restores the reader's position", async ({
  page,
}) => {
  test.skip(posts.length < 2, "No older posts");
  await page.setViewportSize({ width: 390, height: 340 });
  await page.goto("/");
  const row = page.locator(".year-index a").last();
  await row.scrollIntoViewIfNeeded();
  const position = await page.evaluate(() => window.scrollY);
  expect(position).toBeGreaterThan(0);
  await row.click();
  await expect(page.locator("[data-article-body]")).toBeVisible();
  await page.goBack();
  await expect(row).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => window.scrollY))
    .toBeCloseTo(position, 0);
});

test("serves legacy permalinks and a real 404 for missing articles", async ({
  page,
}) => {
  if (posts[0]) {
    const legacy = await page.goto(posts[0].url.slice(0, -1));
    expect(legacy?.status()).toBe(200);
    await expect(page.locator("h1")).toHaveText(posts[0].data.title);
  }
  const response = await page.goto("/posts/no-such-article/");
  expect(response?.status()).toBe(404);
  await expect(page.locator("h1")).toHaveText("没有找到这篇文章");
  await page.locator("main").getByRole("link", { name: "返回首页" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator("main h1")).toBeVisible();
});
