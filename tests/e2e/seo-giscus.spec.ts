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

  test("serves custom frontmatter cover og:image on showcase post and mounts/syncs/remounts Giscus cleanly across View Transitions", async ({
    browser,
    baseURL,
    request,
  }) => {
    const context = await browser.newContext({ baseURL, colorScheme: "light" });
    const page = await context.newPage();

    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        consoleErrors.push(msg.text());
      }
    });
    page.on("pageerror", (error) => {
      pageErrors.push(error.message);
    });

    const giscusSectionMarkup = `
      <section aria-label="文章评论" data-giscus-section data-pagefind-ignore>
        <h2>评论</h2>
        <div
          data-giscus-container
          data-repo="tuzuku/blog"
          data-repo-id="R_kgDOExample"
          data-category="Announcements"
          data-category-id="DIC_kwDOExample"
          data-mapping="pathname"
          data-strict="0"
          data-reactions-enabled="1"
          data-emit-metadata="0"
          data-input-position="top"
          data-lang="zh-CN"
          data-loading="lazy"
        ></div>
      </section>
    `;

    // Inject enabled Giscus container on post detail HTML responses (both initial load & ClientRouter soft-nav fetch)
    await page.route(
      /\/posts\/(?:editorial-paper-writing|technical-writing-showcase)\/?$/,
      async (route) => {
        const resourceType = route.request().resourceType();
        if (resourceType !== "document" && resourceType !== "fetch") {
          await route.continue();
          return;
        }
        const response = await route.fetch();
        const contentType = response.headers()["content-type"] ?? "";
        if (response.status() === 200 && contentType.includes("text/html")) {
          const html = (await response.text()).replace(
            "</article>",
            `${giscusSectionMarkup}</article>`,
          );
          await route.fulfill({ response, body: html });
          return;
        }
        await route.fulfill({ response });
      },
    );

    // Mock https://giscus.app/client.js so it records script attributes and embeds an https://giscus.app iframe
    await page.route("https://giscus.app/client.js", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/javascript; charset=utf-8",
        body: `
          (() => {
            const container = document.querySelector('[data-giscus-container]');
            if (!container) return;
            const script = container.querySelector('script[src="https://giscus.app/client.js"]');
            if (!script) return;
            window.__giscusMounts = window.__giscusMounts || [];
            window.__giscusMounts.push({
              path: window.location.pathname,
              repo: script.getAttribute('data-repo'),
              repoId: script.getAttribute('data-repo-id'),
              category: script.getAttribute('data-category'),
              categoryId: script.getAttribute('data-category-id'),
              mapping: script.getAttribute('data-mapping'),
              lang: script.getAttribute('data-lang'),
              theme: script.getAttribute('data-theme'),
            });
            const iframe = document.createElement('iframe');
            iframe.className = 'giscus-frame';
            iframe.src = 'https://giscus.app/mock-frame';
            container.appendChild(iframe);
          })();
        `,
      });
    });

    // Mock https://giscus.app/mock-frame on the real https://giscus.app origin to verify strict targetOrigin postMessage
    await page.route("https://giscus.app/mock-frame", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "text/html; charset=utf-8",
        body: `<!doctype html><html><body><script>
          window.addEventListener('message', (event) => {
            window.parent.postMessage({ type: '__mockGiscusAck', payload: event.data }, '*');
          });
          window.parent.postMessage({ type: '__mockGiscusReady' }, '*');
        </script></body></html>`,
      });
    });

    await page.addInitScript(() => {
      const win = window as unknown as {
        __giscusThemeMessages?: unknown[];
        __giscusReadyCount?: number;
      };
      win.__giscusThemeMessages = [];
      win.__giscusReadyCount = 0;
      window.addEventListener("message", (event) => {
        if (event.data?.type === "__mockGiscusAck") {
          win.__giscusThemeMessages?.push(event.data.payload);
        }
        if (event.data?.type === "__mockGiscusReady") {
          win.__giscusReadyCount = (win.__giscusReadyCount ?? 0) + 1;
        }
      });
    });

    // 1. Load Demo Post #1 in light mode -> mounts Giscus script with data-theme="light" and 1 iframe
    await page.goto(`/posts/${DEMO_POST_SLUG}`);
    await expect(page.locator("iframe.giscus-frame")).toHaveCount(1);
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            (window as unknown as { __giscusReadyCount?: number })
              .__giscusReadyCount ?? 0,
        ),
      )
      .toBe(1);

    const firstMounts = await page.evaluate(
      () =>
        (
          window as unknown as {
            __giscusMounts?: Array<Record<string, string | null>>;
          }
        ).__giscusMounts ?? [],
    );
    expect(firstMounts).toHaveLength(1);
    expect(firstMounts[0]).toMatchObject({
      repo: "tuzuku/blog",
      repoId: "R_kgDOExample",
      category: "Announcements",
      categoryId: "DIC_kwDOExample",
      mapping: "pathname",
      lang: "zh-CN",
      theme: "light",
    });

    // 2. Toggle theme -> sends postMessage({ giscus: { setConfig: { theme: "dark" } } }, "https://giscus.app")
    await page.locator("[data-theme-toggle]").click();
    await expect(page.locator("html")).toHaveClass(/\bdark\b/);
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            (window as unknown as { __giscusThemeMessages?: unknown[] })
              .__giscusThemeMessages ?? [],
        ),
      )
      .toEqual([{ giscus: { setConfig: { theme: "dark" } } }]);

    // Set soft-navigation sentinel
    await page.evaluate(() => {
      (window as unknown as { __vtSentinel?: boolean }).__vtSentinel = true;
    });

    // 3. Soft-navigate via View Transitions to Demo Post #2 (in active dark mode)
    await page
      .locator('article footer nav a[href="/posts/technical-writing-showcase"]')
      .click();
    await expect(page).toHaveURL(/\/posts\/technical-writing-showcase\/?$/);
    expect(
      await page.evaluate(
        () => (window as unknown as { __vtSentinel?: boolean }).__vtSentinel,
      ),
    ).toBe(true);

    // Custom cover og:image is emitted on Demo Post #2 and resolves over HTTP 200
    const showcaseOgImage = await page
      .locator('head meta[property="og:image"]')
      .getAttribute("content");
    expect(showcaseOgImage).toMatch(
      /\/_astro\/rendering-pipeline[^"]+\.(png|jpe?g|webp)$/i,
    );
    const ogAssetResponse = await request.get(
      new URL(showcaseOgImage ?? "").pathname,
    );
    expect(ogAssetResponse.status()).toBe(200);

    // Giscus remounts cleanly with active dark theme and ZERO duplicate iframes
    await expect(page.locator("iframe.giscus-frame")).toHaveCount(1);
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            (window as unknown as { __giscusReadyCount?: number })
              .__giscusReadyCount ?? 0,
        ),
      )
      .toBe(2);

    const mountsAfterNav = await page.evaluate(
      () =>
        (
          window as unknown as {
            __giscusMounts?: Array<Record<string, string | null>>;
          }
        ).__giscusMounts ?? [],
    );
    expect(mountsAfterNav).toHaveLength(2);
    expect(mountsAfterNav[1]?.theme).toBe("dark");

    // 4. Toggle theme back to light -> exactly ONE new postMessage delivered (no leaked listeners)
    await page.locator("[data-theme-toggle]").click();
    await expect(page.locator("html")).not.toHaveClass(/\bdark\b/);
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            (window as unknown as { __giscusThemeMessages?: unknown[] })
              .__giscusThemeMessages ?? [],
        ),
      )
      .toEqual([
        { giscus: { setConfig: { theme: "dark" } } },
        { giscus: { setConfig: { theme: "light" } } },
      ]);

    // 5. Soft-navigate to /about (no Giscus container) and toggle theme cleanly with zero errors
    await page
      .locator('header nav[aria-label="主导航"] a[href="/about"]')
      .click();
    await expect(page).toHaveURL(/\/about\/?$/);
    await expect(page.locator("iframe.giscus-frame")).toHaveCount(0);
    await page.locator("[data-theme-toggle]").click();
    await expect(page.locator("html")).toHaveClass(/\bdark\b/);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);

    await context.close();
  });
});
