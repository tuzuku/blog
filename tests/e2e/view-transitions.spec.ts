import { expect, test } from "@playwright/test";

const LIGHT_PAPER_RGB = "rgb(252, 251, 249)";
const DARK_CHARCOAL_RGB = "rgb(17, 17, 16)";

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

    // Hop 1: / -> /archive
    await page
      .locator('header nav[aria-label="主导航"] a[href="/archive"]')
      .click();
    await expect(page).toHaveURL(/\/archive\/?$/);
    await expect(page.locator("main h1")).toContainText("归档");
    await waitForPageLoadCount(1);

    // Hop 2: /archive -> /categories
    await page.locator('main a[href="/categories"]').first().click();
    await expect(page).toHaveURL(/\/categories\/?$/);
    await expect(page.locator("main h1")).toContainText("分类");
    await waitForPageLoadCount(2);

    // Hop 3: /categories -> /tags
    await page.locator('main a[href="/tags"]').first().click();
    await expect(page).toHaveURL(/\/tags\/?$/);
    await expect(page.locator("main h1")).toContainText("标签");
    await waitForPageLoadCount(3);

    // Hop 4: /tags -> /
    await page.locator('header nav[aria-label="主导航"] a[href="/"]').click();
    await expect(page).toHaveURL(/\/$/);
    await waitForPageLoadCount(4);

    // Hop 5: / -> /posts/tools-for-managing-stress
    await page
      .locator('main a[href="/posts/tools-for-managing-stress"]')
      .first()
      .click();
    await expect(page).toHaveURL(/\/posts\/tools-for-managing-stress\/?$/);
    await expect(page.locator("article h1")).toContainText(
      "管理压力和焦虑的工具",
    );
    await waitForPageLoadCount(5);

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
    expect(journeyState.swapCount).toBe(5);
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
    await mobileNav.locator('a[href="/archive"]').click();
    await expect(page).toHaveURL(/\/archive\/?$/);
    await expect(page.locator("main h1")).toContainText("归档");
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
      .locator('main a[href="/posts/tools-for-managing-stress"]')
      .first()
      .click();
    await expect(page).toHaveURL(/\/posts\/tools-for-managing-stress\/?$/);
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
      .locator("a[data-toc-link]", { hasText: "压力的三种时间尺度" })
      .click();
    await expect(mobileToc).not.toHaveAttribute("open", "");

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);

    await context.close();
  });

  test("soft-navigates across published posts with TOC scroll-spy, code copy, theme toggle, and zero Mermaid overhead", async ({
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

    await page.goto("/archive", { waitUntil: "networkidle" });
    expect(mermaidRequests).toEqual([]);

    await page.evaluate(() => {
      (window as unknown as { __vtSentinel?: boolean }).__vtSentinel = true;
    });

    await page.locator('header nav[aria-label="主导航"] a[href="/"]').click();
    await expect(page).toHaveURL(/\/$/);

    await page
      .locator('main a[href="/posts/tools-for-managing-stress"]')
      .first()
      .click();
    await expect(page).toHaveURL(/\/posts\/tools-for-managing-stress\/?$/);
    await expect(page.locator("article h1")).toContainText(
      "管理压力和焦虑的工具",
    );

    expect(mermaidRequests).toEqual([]);
    expect(
      await page.evaluate(
        () => (window as unknown as { __vtSentinel?: boolean }).__vtSentinel,
      ),
    ).toBe(true);

    const stressToc = page.locator("[data-toc-desktop]");
    await expect(stressToc.locator("a[data-toc-link]").first()).toHaveAttribute(
      "aria-current",
      "location",
    );
    await page.evaluate(() => {
      const heading = document.getElementById("压力的三种时间尺度");
      if (heading) {
        window.scrollTo(
          0,
          heading.getBoundingClientRect().top + window.scrollY - 90,
        );
      }
    });
    await expect(
      stressToc.locator("a[data-toc-link]", {
        hasText: "压力的三种时间尺度",
      }),
    ).toHaveAttribute("aria-current", "location");

    await page.locator('header nav[aria-label="主导航"] a[href="/"]').click();
    await expect(page).toHaveURL(/\/$/);
    await page
      .locator('main a[href="/posts/spring-common-annotations"]')
      .first()
      .click();
    await expect(page).toHaveURL(/\/posts\/spring-common-annotations\/?$/);
    await expect(page.locator("article h1")).toContainText(
      "Spring 常用注解总结",
    );
    expect(
      await page.evaluate(
        () => (window as unknown as { __vtSentinel?: boolean }).__vtSentinel,
      ),
    ).toBe(true);

    await page.locator("[data-theme-toggle]").click();
    await expect(page.locator("html")).toHaveClass(/\bdark\b/);

    const copyButton = page
      .locator('[data-code-block][data-language="java"] [data-code-copy]')
      .first();
    await copyButton.click();
    await expect(copyButton).toContainText("已复制");
    await expect(copyButton).toHaveAttribute("data-copied", "true");

    const springToc = page.locator("[data-toc-desktop]");
    const lastSpringTocLink = springToc.locator("a[data-toc-link]").last();
    await page.evaluate(() => {
      window.scrollTo(0, document.documentElement.scrollHeight);
    });
    await expect(lastSpringTocLink).toHaveAttribute("aria-current", "location");

    expect(mermaidRequests).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);

    await context.close();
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

    // Multi-hop soft nav before invoking Cmd/Ctrl + K: / -> /archive -> /categories -> /tags
    await page
      .locator('header nav[aria-label="主导航"] a[href="/archive"]')
      .click();
    await expect(page).toHaveURL(/\/archive\/?$/);

    await page.locator('main a[href="/categories"]').first().click();
    await expect(page).toHaveURL(/\/categories\/?$/);

    await page.locator('main a[href="/tags"]').first().click();
    await expect(page).toHaveURL(/\/tags\/?$/);

    // Single Cmd/Ctrl + K press opens search modal (never double-toggled closed)
    await page.keyboard.press("ControlOrMeta+k");
    const dialog = page.locator("[data-search-dialog]");
    const input = page.locator("[data-search-input]");
    await expect(dialog).toBeVisible();
    await expect(input).toBeFocused();

    // Search Chinese article keyword and soft-navigate to target post
    await input.fill("生理性叹气");
    const postResult = dialog.locator(
      'a[data-search-result-link][href^="/posts/tools-for-managing-stress"]',
    );
    await expect(postResult).toBeVisible();
    await expect(postResult.locator("[data-search-result-type]")).toHaveText(
      "文章",
    );

    await postResult.click();
    await expect(page).toHaveURL(/\/posts\/tools-for-managing-stress\/?$/);
    await expect(page.locator("article h1")).toContainText(
      "管理压力和焦虑的工具",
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

    // Reopen search modal on post detail page via Cmd/Ctrl + K, search second post, and soft-navigate cleanly
    await page.keyboard.press("ControlOrMeta+k");
    await expect(page.locator("[data-search-dialog]")).toBeVisible();
    await expect(page.locator("[data-search-input]")).toBeFocused();

    await page.locator("[data-search-input]").fill("Spring");
    const springResult = page
      .locator("[data-search-dialog]")
      .locator(
        'a[data-search-result-link][href^="/posts/spring-common-annotations"]',
      );
    await expect(springResult).toBeVisible();
    await expect(springResult.locator("[data-search-result-type]")).toHaveText(
      "文章",
    );

    await springResult.click();
    await expect(page).toHaveURL(/\/posts\/spring-common-annotations\/?$/);
    await expect(page.locator("article h1")).toContainText(
      "Spring 常用注解总结",
    );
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
