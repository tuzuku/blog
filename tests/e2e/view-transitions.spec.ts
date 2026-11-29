import { expect, test } from "@playwright/test";

const LIGHT_PAPER_RGB = "rgb(250, 249, 246)";
const DARK_CHARCOAL_RGB = "rgb(22, 22, 21)";

test.describe("Astro View Transitions (ClientRouter) & client lifecycle convergence", () => {
  test("preserves dark mode with zero light flash and single-click theme toggling across multi-hop soft navigations", async ({
    browser,
    baseURL,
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

    await page.goto("/");

    // Toggle to dark mode on homepage
    await page.locator("[data-theme-toggle]").click();
    await expect(page.locator("html")).toHaveClass(/\bdark\b/);
    await expect(page.locator("[data-theme-toggle]")).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    // Install soft-nav sentinel + zero-FOUC dark class probe + theme:change counter
    await page.evaluate(() => {
      const win = window as unknown as {
        __vtSentinel?: boolean;
        __darkDrops?: string[];
        __swapCount?: number;
        __pageLoadCount?: number;
        __themeChangeEvents?: string[];
        __probeActive?: boolean;
      };
      win.__vtSentinel = true;
      win.__darkDrops = [];
      win.__swapCount = 0;
      win.__pageLoadCount = 0;
      win.__themeChangeEvents = [];
      win.__probeActive = true;

      const observer = new MutationObserver(() => {
        if (
          win.__probeActive &&
          !document.documentElement.classList.contains("dark")
        ) {
          win.__darkDrops?.push("mutation");
        }
      });
      observer.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["class", "data-theme"],
      });

      document.addEventListener("astro:after-swap", () => {
        win.__swapCount = (win.__swapCount ?? 0) + 1;
        if (
          win.__probeActive &&
          !document.documentElement.classList.contains("dark")
        ) {
          win.__darkDrops?.push("after-swap");
        }
      });

      document.addEventListener("astro:page-load", () => {
        win.__pageLoadCount = (win.__pageLoadCount ?? 0) + 1;
        if (
          win.__probeActive &&
          !document.documentElement.classList.contains("dark")
        ) {
          win.__darkDrops?.push("page-load");
        }
      });

      window.addEventListener("theme:change", (event) => {
        const detail = (event as CustomEvent<{ theme?: string }>).detail;
        win.__themeChangeEvents?.push(detail?.theme ?? "unknown");
      });
    });

    const waitForPageLoadCount = async (expectedCount: number) => {
      await expect
        .poll(() =>
          page.evaluate(
            () =>
              (window as unknown as { __pageLoadCount?: number })
                .__pageLoadCount ?? 0,
          ),
        )
        .toBe(expectedCount);
    };

    // Hop 1: / -> /posts
    await page
      .locator('header nav[aria-label="主导航"] a[href="/posts"]')
      .click();
    await expect(page).toHaveURL(/\/posts\/?$/);
    await expect(page.locator("main h1")).toContainText("文章");
    await waitForPageLoadCount(1);

    // Hop 2: /posts -> /categories
    await page.locator('main a[href="/categories"]').first().click();
    await expect(page).toHaveURL(/\/categories\/?$/);
    await expect(page.locator("main h1")).toContainText("分类");
    await waitForPageLoadCount(2);

    // Hop 3: /categories -> /tags
    await page.locator('main a[href="/tags"]').first().click();
    await expect(page).toHaveURL(/\/tags\/?$/);
    await expect(page.locator("main h1")).toContainText("标签");
    await waitForPageLoadCount(3);

    // Hop 4: /tags -> /archive
    await page.locator('main a[href="/archive"]').first().click();
    await expect(page).toHaveURL(/\/archive\/?$/);
    await expect(page.locator("main h1")).toContainText("归档");
    await waitForPageLoadCount(4);

    // Hop 5: /archive -> /about
    await page
      .locator('header nav[aria-label="主导航"] a[href="/about"]')
      .click();
    await expect(page).toHaveURL(/\/about\/?$/);
    await expect(page.locator("main h1")).toContainText("关于");
    await waitForPageLoadCount(5);

    // Hop 6: /about -> /posts
    await page
      .locator('header nav[aria-label="主导航"] a[href="/posts"]')
      .click();
    await expect(page).toHaveURL(/\/posts\/?$/);
    await waitForPageLoadCount(6);

    // Hop 7: /posts -> /posts/editorial-paper-writing
    await page
      .locator('main a[href="/posts/editorial-paper-writing"]')
      .first()
      .click();
    await expect(page).toHaveURL(/\/posts\/editorial-paper-writing\/?$/);
    await expect(page.locator("article h1")).toContainText(
      "用温暖纸张风搭建纯静态中文技术博客",
    );
    await waitForPageLoadCount(7);

    // Confirm genuine soft navigation throughout and ZERO dark-mode flashes/drops
    const journeyState = await page.evaluate(() => {
      const win = window as unknown as {
        __vtSentinel?: boolean;
        __darkDrops?: string[];
        __swapCount?: number;
        __themeChangeEvents?: string[];
        __probeActive?: boolean;
      };
      win.__probeActive = false;
      return {
        sentinel: win.__vtSentinel,
        darkDrops: win.__darkDrops ?? [],
        swapCount: win.__swapCount ?? 0,
        themeChangeEvents: win.__themeChangeEvents ?? [],
        isDark: document.documentElement.classList.contains("dark"),
        dataTheme: document.documentElement.dataset.theme,
        bodyBg: getComputedStyle(document.body).backgroundColor,
      };
    });

    expect(journeyState.sentinel).toBe(true);
    expect(journeyState.swapCount).toBe(7);
    expect(journeyState.darkDrops).toEqual([]);
    expect(journeyState.isDark).toBe(true);
    expect(journeyState.dataTheme).toBe("dark");
    expect(journeyState.bodyBg).toBe(DARK_CHARCOAL_RGB);
    expect(journeyState.themeChangeEvents).toEqual([]);
    await expect(page.locator("[data-theme-toggle]")).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    // Single click after 6 soft hops must flip theme ONCE (no double-binding)
    await page.locator("[data-theme-toggle]").click();
    await expect(page.locator("html")).not.toHaveClass(/\bdark\b/);
    await expect(page.locator("[data-theme-toggle]")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(
      await page.evaluate(
        () => getComputedStyle(document.body).backgroundColor,
      ),
    ).toBe(LIGHT_PAPER_RGB);
    expect(
      await page.evaluate(
        () =>
          (window as unknown as { __themeChangeEvents?: string[] })
            .__themeChangeEvents,
      ),
    ).toEqual(["light"]);

    // Second single click flips back to dark ONCE
    await page.locator("[data-theme-toggle]").click();
    await expect(page.locator("html")).toHaveClass(/\bdark\b/);
    await expect(page.locator("[data-theme-toggle]")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(
      await page.evaluate(
        () => getComputedStyle(document.body).backgroundColor,
      ),
    ).toBe(DARK_CHARCOAL_RGB);
    expect(
      await page.evaluate(
        () =>
          (window as unknown as { __themeChangeEvents?: string[] })
            .__themeChangeEvents,
      ),
    ).toEqual(["light", "dark"]);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);

    await context.close();
  });

  test("soft-navigates via mobile navigation drawer and keeps drawer state clean across hops and browser back", async ({
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext({
      baseURL,
      viewport: { width: 375, height: 812 },
    });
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

    await page.goto("/");
    await page.evaluate(() => {
      (window as unknown as { __vtSentinel?: boolean }).__vtSentinel = true;
    });

    const menuToggle = page.locator("[data-mobile-menu-toggle]");
    const mobileNav = page.locator("#mobile-nav");

    await menuToggle.click();
    await expect(menuToggle).toHaveAttribute("aria-expanded", "true");
    await expect(mobileNav).toBeVisible();

    // Navigate via mobile drawer link
    await mobileNav.locator('a[href="/about"]').click();
    await expect(page).toHaveURL(/\/about\/?$/);
    await expect(page.locator("main h1")).toContainText("关于");
    await expect(menuToggle).toHaveAttribute("aria-expanded", "false");
    await expect(mobileNav).toBeHidden();

    // Sentinel proves genuine soft nav
    expect(
      await page.evaluate(
        () => (window as unknown as { __vtSentinel?: boolean }).__vtSentinel,
      ),
    ).toBe(true);

    // Single click on destination page opens drawer cleanly (no double-binding)
    await menuToggle.click();
    await expect(menuToggle).toHaveAttribute("aria-expanded", "true");
    await expect(mobileNav).toBeVisible();

    // Navigating back while drawer is open closes drawer cleanly
    await page.goBack();
    await expect(page).toHaveURL(/\/$/);
    await expect(menuToggle).toHaveAttribute("aria-expanded", "false");
    await expect(mobileNav).toBeHidden();
    expect(
      await page.evaluate(
        () => (window as unknown as { __vtSentinel?: boolean }).__vtSentinel,
      ),
    ).toBe(true);

    // Soft-navigate from homepage to a post detail page and verify mobile collapsible TOC works
    await page
      .locator('main a[href="/posts/editorial-paper-writing"]')
      .first()
      .click();
    await expect(page).toHaveURL(/\/posts\/editorial-paper-writing\/?$/);
    expect(
      await page.evaluate(
        () => (window as unknown as { __vtSentinel?: boolean }).__vtSentinel,
      ),
    ).toBe(true);

    const mobileToc = page.locator("details[data-toc-mobile]");
    await expect(mobileToc).toBeVisible();
    await expect(mobileToc).not.toHaveAttribute("open", "");
    await mobileToc.locator("summary").click();
    await expect(mobileToc).toHaveAttribute("open", "");
    await mobileToc
      .locator("a[data-toc-link]", { hasText: "本地图片同仓托管" })
      .click();
    await expect(mobileToc).not.toHaveAttribute("open", "");

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);

    await context.close();
  });

  test("soft-navigates from non-Mermaid routes into showcase post with lazy Mermaid, theme re-render, code copy, lightbox, and TOC scroll-spy", async ({
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext({
      baseURL,
      colorScheme: "light",
      viewport: { width: 1280, height: 800 },
      permissions: ["clipboard-read", "clipboard-write"],
    });
    const page = await context.newPage();

    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    const mermaidRequests: string[] = [];

    page.on("console", (msg) => {
      if (msg.type() === "error") {
        consoleErrors.push(msg.text());
      }
    });
    page.on("pageerror", (error) => {
      pageErrors.push(error.message);
    });
    page.on("request", (request) => {
      if (/mermaid/i.test(request.url())) {
        mermaidRequests.push(request.url());
      }
    });

    // Start on non-Mermaid /about
    await page.goto("/about", { waitUntil: "networkidle" });
    expect(mermaidRequests).toEqual([]);

    await page.evaluate(() => {
      (window as unknown as { __vtSentinel?: boolean }).__vtSentinel = true;
    });

    // Soft-nav across multiple non-Mermaid routes: /about -> / -> /posts -> /posts/editorial-paper-writing
    await page.locator('header nav[aria-label="主导航"] a[href="/"]').click();
    await expect(page).toHaveURL(/\/$/);

    await page
      .locator('header nav[aria-label="主导航"] a[href="/posts"]')
      .click();
    await expect(page).toHaveURL(/\/posts\/?$/);

    await page
      .locator('main a[href="/posts/editorial-paper-writing"]')
      .first()
      .click();
    await expect(page).toHaveURL(/\/posts\/editorial-paper-writing\/?$/);
    await expect(page.locator("article h1")).toContainText(
      "用温暖纸张风搭建纯静态中文技术博客",
    );

    // Still ZERO Mermaid network requests across all non-Mermaid soft hops
    expect(mermaidRequests).toEqual([]);
    expect(
      await page.evaluate(
        () => (window as unknown as { __vtSentinel?: boolean }).__vtSentinel,
      ),
    ).toBe(true);

    // Desktop TOC scroll-spy works after soft navigation into Demo Post #1
    const post1Toc = page.locator("[data-toc-desktop]");
    await expect(post1Toc.locator("a[data-toc-link]").first()).toHaveAttribute(
      "aria-current",
      "location",
    );
    await page.evaluate(() => {
      const heading = document.getElementById("稳定永久链接与内容约束");
      if (heading) {
        window.scrollTo(
          0,
          heading.getBoundingClientRect().top + window.scrollY - 90,
        );
      }
    });
    await expect(
      post1Toc.locator("a[data-toc-link]", {
        hasText: "稳定永久链接与内容约束",
      }),
    ).toHaveAttribute("aria-current", "location");

    // Soft-navigate into Mermaid showcase post via adjacent post link
    await page
      .locator('article footer nav a[href="/posts/technical-writing-showcase"]')
      .click();
    await expect(page).toHaveURL(/\/posts\/technical-writing-showcase\/?$/);
    await expect(page.locator("article h1")).toContainText(
      "技术写作排版全特性展示",
    );
    expect(
      await page.evaluate(
        () => (window as unknown as { __vtSentinel?: boolean }).__vtSentinel,
      ),
    ).toBe(true);

    // Mermaid dynamically loads and renders both diagrams in light theme
    const diagrams = page.locator("[data-mermaid-diagram]");
    await expect(diagrams).toHaveCount(2);
    await expect(diagrams.nth(0)).toHaveAttribute(
      "data-mermaid-rendered",
      "true",
    );
    await expect(diagrams.nth(0)).toHaveAttribute(
      "data-mermaid-theme",
      "light",
    );
    await expect(diagrams.nth(1)).toHaveAttribute(
      "data-mermaid-rendered",
      "true",
    );
    await expect(diagrams.nth(1)).toHaveAttribute(
      "data-mermaid-theme",
      "light",
    );
    await expect(diagrams.nth(0).locator("svg")).toBeVisible();
    await expect(diagrams.nth(1).locator("svg")).toBeVisible();

    expect(mermaidRequests.length).toBeGreaterThanOrEqual(1);
    for (const url of mermaidRequests) {
      expect(url).toContain("/_astro/");
      expect(url).not.toMatch(/cdn\.jsdelivr\.net|unpkg\.com/i);
    }

    const lightSvgMarkup = await diagrams.nth(0).locator("svg").innerHTML();

    // Toggle theme once -> Mermaid re-renders in dark mode
    await page.locator("[data-theme-toggle]").click();
    await expect(page.locator("html")).toHaveClass(/\bdark\b/);
    await expect(diagrams.nth(0)).toHaveAttribute("data-mermaid-theme", "dark");
    await expect(diagrams.nth(1)).toHaveAttribute("data-mermaid-theme", "dark");
    const darkSvgMarkup = await diagrams.nth(0).locator("svg").innerHTML();
    expect(darkSvgMarkup).not.toBe(lightSvgMarkup);

    // Code copy button works after soft navigation
    const copyButton = page
      .locator('[data-code-block][data-language="ts"] [data-code-copy]')
      .first();
    await copyButton.click();
    await expect(copyButton).toContainText("已复制");
    await expect(copyButton).toHaveAttribute("data-copied", "true");

    // Desktop TOC scroll-spy works on showcase post after soft navigation
    const showcaseToc = page.locator("[data-toc-desktop]");
    const lastShowcaseTocLink = showcaseToc.locator("a[data-toc-link]").last();
    await page.evaluate(() => {
      window.scrollTo(0, document.documentElement.scrollHeight);
    });
    await expect(lastShowcaseTocLink).toHaveAttribute(
      "aria-current",
      "location",
    );

    // Image lightbox opens & closes cleanly via ESC, then reopens cleanly
    const showcaseImg = page.locator("article .prose img").first();
    await showcaseImg.scrollIntoViewIfNeeded();
    await showcaseImg.click();
    const lightbox = page.locator("dialog[data-image-lightbox]");
    await expect(lightbox).toBeVisible();
    await expect(lightbox).toHaveAttribute("open", "");
    await expect(lightbox.locator("[data-lightbox-caption]")).toContainText(
      "静态博客技术写作渲染管线示意",
    );

    await page.keyboard.press("Escape");
    await expect(lightbox).toBeHidden();

    // Reopen lightbox and navigate back via browser history while open
    await showcaseImg.click();
    await expect(lightbox).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(/\/posts\/editorial-paper-writing\/?$/);
    expect(
      await page.evaluate(
        () => (window as unknown as { __vtSentinel?: boolean }).__vtSentinel,
      ),
    ).toBe(true);
    await expect(page.locator("dialog[data-image-lightbox][open]")).toHaveCount(
      0,
    );

    // Lightbox rebinds cleanly to Demo Post #1's image
    const post1Img = page.locator("article .prose img").first();
    await post1Img.scrollIntoViewIfNeeded();
    await post1Img.click();
    const post1Lightbox = page.locator("dialog[data-image-lightbox]");
    await expect(post1Lightbox).toBeVisible();
    await expect(
      post1Lightbox.locator("[data-lightbox-caption]"),
    ).toContainText("温暖纸张社论阅读版式示意");
    await post1Lightbox.locator("[data-lightbox-close]").click();
    await expect(post1Lightbox).toBeHidden();

    // Forward back into showcase post -> Mermaid renders in active dark mode and flips back to light on single click
    await page.goForward();
    await expect(page).toHaveURL(/\/posts\/technical-writing-showcase\/?$/);
    await expect(diagrams.nth(0)).toHaveAttribute(
      "data-mermaid-rendered",
      "true",
    );
    await expect(diagrams.nth(0)).toHaveAttribute("data-mermaid-theme", "dark");
    await expect(diagrams.nth(1)).toHaveAttribute("data-mermaid-theme", "dark");

    await page.locator("[data-theme-toggle]").click();
    await expect(page.locator("html")).not.toHaveClass(/\bdark\b/);
    await expect(diagrams.nth(0)).toHaveAttribute(
      "data-mermaid-theme",
      "light",
    );
    await expect(diagrams.nth(1)).toHaveAttribute(
      "data-mermaid-theme",
      "light",
    );

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);

    await context.close();
  });

  test("soft-navigates to /memos with tag filtering, card tag pills, load-more slicing, and browser history back preservation", async ({
    page,
  }) => {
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

    // Slice /memos to 2 per page for both document and ClientRouter fetch requests
    await page.route(/\/memos\/?(?:\?.*)?$/, async (route) => {
      const resourceType = route.request().resourceType();
      if (resourceType !== "document" && resourceType !== "fetch") {
        await route.continue();
        return;
      }
      const response = await route.fetch();
      const contentType = response.headers()["content-type"] ?? "";
      if (response.status() === 200 && contentType.includes("text/html")) {
        const html = (await response.text()).replace(
          /data-page-size="\d+"/,
          'data-page-size="2"',
        );
        await route.fulfill({ response, body: html });
        return;
      }
      await route.fulfill({ response });
    });

    await page.goto("/");
    await page.evaluate(() => {
      (window as unknown as { __vtSentinel?: boolean }).__vtSentinel = true;
    });

    // Soft-nav / -> /posts -> /memos
    await page
      .locator('header nav[aria-label="主导航"] a[href="/posts"]')
      .click();
    await expect(page).toHaveURL(/\/posts\/?$/);

    await page
      .locator('header nav[aria-label="主导航"] a[href="/memos"]')
      .click();
    await expect(page).toHaveURL(/\/memos\/?$/);
    await expect(page.locator("main h1")).toHaveText("动态");
    expect(
      await page.evaluate(
        () => (window as unknown as { __vtSentinel?: boolean }).__vtSentinel,
      ),
    ).toBe(true);

    const visibleMemos = page.locator("[data-memo-item]:visible");
    const loadMoreBtn = page.locator("[data-memos-load-more]");

    await expect(visibleMemos).toHaveCount(2);
    await expect(loadMoreBtn).toBeVisible();
    await expect(loadMoreBtn).toContainText("剩余 1 条");

    // Click tag filter and verify ClientRouter history.state is preserved (not overwritten with null)
    await page.locator('[data-memo-filter="阅读"]').click();
    await expect(page.locator('[data-memo-filter="阅读"]')).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(visibleMemos).toHaveCount(2);
    expect(new URL(page.url()).searchParams.get("tag")).toBe("阅读");
    expect(await page.evaluate(() => window.history.state)).not.toBeNull();

    // Reset with 全部 and click 加载更多
    await page.locator('[data-memo-filter="all"]').click();
    await expect(visibleMemos).toHaveCount(2);
    await expect(loadMoreBtn).toBeVisible();

    await loadMoreBtn.click();
    await expect(visibleMemos).toHaveCount(3);
    await expect(loadMoreBtn).toBeHidden();

    // Click card tag pill #工具 -> filters to 1 memo
    await page.locator('[data-memo-tag-trigger="工具"]').first().click();
    await expect(page.locator('[data-memo-filter="工具"]')).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(visibleMemos).toHaveCount(1);
    expect(new URL(page.url()).searchParams.get("tag")).toBe("工具");

    // Soft-nav away to /about, then press browser Back -> ClientRouter soft-navigates back & restores ?tag=工具
    await page
      .locator('header nav[aria-label="主导航"] a[href="/about"]')
      .click();
    await expect(page).toHaveURL(/\/about\/?$/);
    await expect(page.locator("main h1")).toContainText("关于");

    await page.goBack();
    await expect(page).toHaveURL(/\/memos\/?\?tag=%E5%B7%A5%E5%85%B7$/);
    await expect(page.locator("main h1")).toHaveText("动态");
    await expect(page.locator('[data-memo-filter="工具"]')).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(visibleMemos).toHaveCount(1);
    expect(
      await page.evaluate(
        () => (window as unknown as { __vtSentinel?: boolean }).__vtSentinel,
      ),
    ).toBe(true);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test("opens Pagefind search modal via Cmd/Ctrl+K after multi-hop soft navigations, searches Chinese content, and soft-navigates cleanly", async ({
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

    await page.goto("/");
    await page.evaluate(() => {
      (window as unknown as { __vtSentinel?: boolean }).__vtSentinel = true;
    });

    // Multi-hop soft nav before invoking Cmd/Ctrl + K: / -> /archive -> /categories -> /about
    await page
      .locator('header nav[aria-label="主导航"] a[href="/archive"]')
      .click();
    await expect(page).toHaveURL(/\/archive\/?$/);

    await page.locator('main a[href="/categories"]').first().click();
    await expect(page).toHaveURL(/\/categories\/?$/);

    await page
      .locator('header nav[aria-label="主导航"] a[href="/about"]')
      .click();
    await expect(page).toHaveURL(/\/about\/?$/);

    // Single Cmd/Ctrl + K press opens search modal (never double-toggled closed)
    await page.keyboard.press("ControlOrMeta+k");
    const dialog = page.locator("[data-search-dialog]");
    const input = page.locator("[data-search-input]");
    await expect(dialog).toBeVisible();
    await expect(input).toBeFocused();

    // Search Chinese article keyword and soft-navigate to target post
    await input.fill("温暖纸张");
    const postResult = dialog.locator(
      'a[data-search-result-link][href^="/posts/editorial-paper-writing"]',
    );
    await expect(postResult).toBeVisible();
    await expect(postResult.locator("[data-search-result-type]")).toHaveText(
      "文章",
    );

    await postResult.click();
    await expect(page).toHaveURL(/\/posts\/editorial-paper-writing\/?$/);
    await expect(page.locator("article h1")).toContainText(
      "用温暖纸张风搭建纯静态中文技术博客",
    );
    await expect(page.locator("[data-search-dialog]")).toBeHidden();
    expect(
      await page.evaluate(
        () => (window as unknown as { __vtSentinel?: boolean }).__vtSentinel,
      ),
    ).toBe(true);

    // Unconfigured Giscus remains completely silent across post-to-post soft nav + theme toggle
    await expect(page.locator("[data-giscus-section]")).toHaveCount(0);
    await expect(page.locator("iframe.giscus-frame")).toHaveCount(0);
    await page.locator("[data-theme-toggle]").click();
    await expect(page.locator("html")).toHaveClass(/\bdark\b/);

    // Reopen search modal on post detail page via Cmd/Ctrl + K, search Chinese memo keyword, and soft-navigate to /memos
    await page.keyboard.press("ControlOrMeta+k");
    await expect(page.locator("[data-search-dialog]")).toBeVisible();
    await expect(page.locator("[data-search-input]")).toBeFocused();

    await page.locator("[data-search-input]").fill("深模块");
    const memoResult = page
      .locator("[data-search-dialog]")
      .locator('a[data-search-result-link][href^="/memos"]');
    await expect(memoResult).toBeVisible();
    await expect(memoResult.locator("[data-search-result-type]")).toHaveText(
      "动态",
    );

    await memoResult.click();
    await expect(page).toHaveURL(/\/memos\/?$/);
    await expect(page.locator("main h1")).toHaveText("动态");
    await expect(page.locator("[data-search-dialog]")).toBeHidden();
    await expect(page.locator("html")).toHaveClass(/\bdark\b/);
    expect(
      await page.evaluate(
        () => (window as unknown as { __vtSentinel?: boolean }).__vtSentinel,
      ),
    ).toBe(true);

    expect(giscusRequests).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
