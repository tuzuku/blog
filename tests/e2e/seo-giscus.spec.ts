import { expect, test } from "@playwright/test";

const DEMO_POST_SLUG = "editorial-paper-writing";
const DEMO_POST_TITLE = "用温暖纸张风搭建纯静态中文技术博客";

test.describe("RSS, Sitemap, SEO / Open Graph, and unconfigured Giscus", () => {
  test("renders post detail page with complete article SEO/OG/RSS metadata, hidden Giscus, and zero console errors", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    const giscusRequests: string[] = [];

    page.on("console", (msg) => {
      if (msg.type() === "error") {
        consoleErrors.push(msg.text());
      }
    });
    page.on("pageerror", (error) => {
      pageErrors.push(error.message);
    });
    page.on("request", (request) => {
      if (/giscus\.app/i.test(request.url())) {
        giscusRequests.push(request.url());
      }
    });

    await page.goto(`/posts/${DEMO_POST_SLUG}`);

    // RSS alternate & sitemap discovery links
    const rssLink = page.locator(
      'head link[rel="alternate"][type="application/rss+xml"]',
    );
    await expect(rssLink).toHaveCount(1);
    await expect(rssLink).toHaveAttribute("href", /\/rss\.xml$/);

    const sitemapLink = page.locator('head link[rel="sitemap"]');
    await expect(sitemapLink).toHaveAttribute("href", "/sitemap-index.xml");

    // Canonical, Open Graph, and Twitter Card meta tags
    await expect(page.locator('head link[rel="canonical"]')).toHaveAttribute(
      "href",
      new RegExp(`/posts/${DEMO_POST_SLUG}/?$`),
    );
    await expect(page.locator('head meta[property="og:type"]')).toHaveAttribute(
      "content",
      "article",
    );
    await expect(
      page.locator('head meta[property="og:title"]'),
    ).toHaveAttribute("content", DEMO_POST_TITLE);
    await expect(
      page.locator('head meta[property="og:locale"]'),
    ).toHaveAttribute("content", "zh_CN");
    await expect(
      page.locator('head meta[property="og:image"]'),
    ).toHaveAttribute("content", /^https?:\/\/.+\/og-default\.png$/);
    await expect(
      page.locator('head meta[property="article:published_time"]'),
    ).toHaveAttribute("content", "2026-03-15T00:00:00.000Z");
    await expect(
      page.locator('head meta[property="article:modified_time"]'),
    ).toHaveAttribute("content", "2026-03-20T00:00:00.000Z");
    await expect(
      page.locator('head meta[name="twitter:card"]'),
    ).toHaveAttribute("content", "summary_large_image");
    await expect(
      page.locator('head meta[name="twitter:image"]'),
    ).toHaveAttribute("content", /^https?:\/\/.+\/og-default\.png$/);

    // Unconfigured Giscus renders nothing and makes zero network requests
    await expect(page.locator("[data-giscus-section]")).toHaveCount(0);
    await expect(page.locator("[data-giscus-container]")).toHaveCount(0);
    await expect(page.locator("iframe.giscus-frame")).toHaveCount(0);
    await expect(page.locator('script[src*="giscus.app"]')).toHaveCount(0);

    // Toggling theme with Giscus hidden emits zero errors
    await page.locator("[data-theme-toggle]").click();
    await expect(page.locator("html")).toHaveClass(/\bdark\b/);

    expect(giscusRequests).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test("serves /rss.xml, /sitemap-index.xml, /sitemap-0.xml, and default OG PNG asset over HTTP", async ({
    request,
  }) => {
    const rssResponse = await request.get("/rss.xml");
    expect(rssResponse.status()).toBe(200);
    const rssBody = await rssResponse.text();
    expect(rssBody).toContain("<rss");
    expect(rssBody).toContain(DEMO_POST_TITLE);
    expect(rssBody).toContain("<content:encoded>");
    expect(rssBody).not.toContain("draft-writing-template");
    expect(rssBody).not.toContain("晚上把书桌重新收拾了一遍");

    const sitemapIndexResponse = await request.get("/sitemap-index.xml");
    expect(sitemapIndexResponse.status()).toBe(200);
    expect(await sitemapIndexResponse.text()).toContain("<sitemapindex");

    const sitemapZeroResponse = await request.get("/sitemap-0.xml");
    expect(sitemapZeroResponse.status()).toBe(200);
    const sitemapZeroBody = await sitemapZeroResponse.text();
    expect(sitemapZeroBody).toContain(`/posts/${DEMO_POST_SLUG}/`);
    expect(sitemapZeroBody).not.toContain("draft-writing-template");

    const ogResponse = await request.get("/og-default.png");
    expect(ogResponse.status()).toBe(200);
    expect(ogResponse.headers()["content-type"]).toContain("image/png");
    const ogBytes = await ogResponse.body();
    expect(ogBytes.subarray(0, 8)).toEqual(
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    );
  });
});
