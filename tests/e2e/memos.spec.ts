import { expect, test } from "@playwright/test";

test.describe("Memos microblog timeline & homepage preview", () => {
  test("homepage shows recent memos preview in reverse-chronological order and links to /memos", async ({
    page,
  }) => {
    await page.goto("/");

    const previewSection = page.locator(
      'section[aria-labelledby="recent-memos-heading"]',
    );
    await expect(previewSection).toBeVisible();
    await expect(previewSection.locator("h2")).toHaveText("最近动态");

    const previewCards = previewSection.locator("[data-home-memo-card]");
    await expect(previewCards).toHaveCount(3);

    const timestamps = await previewCards
      .locator("time")
      .evaluateAll((els) =>
        els.map((el) => Date.parse(el.getAttribute("datetime") ?? "")),
      );
    expect(timestamps[0]).toBeGreaterThan(timestamps[1] ?? 0);
    expect(timestamps[1]).toBeGreaterThan(timestamps[2] ?? 0);

    const viewAllLink = previewSection.locator('a[href="/memos"]');
    await expect(viewAllLink).toContainText("查看全部");
    await viewAllLink.click();

    await expect(page).toHaveURL(/\/memos\/?$/);
    await expect(page.locator("main h1")).toHaveText("动态");
  });

  test("renders /memos waterfall in reverse-chronological order with local image and zero comments", async ({
    page,
  }) => {
    await page.goto("/memos");

    const visibleMemos = page.locator("[data-memo-item]:visible");
    await expect(visibleMemos).toHaveCount(3);

    const timestamps = await visibleMemos
      .locator("time")
      .evaluateAll((els) =>
        els.map((el) => Date.parse(el.getAttribute("datetime") ?? "")),
      );
    expect(timestamps[0]).toBeGreaterThan(timestamps[1] ?? 0);
    expect(timestamps[1]).toBeGreaterThan(timestamps[2] ?? 0);

    // Local co-located image loads cleanly in the browser
    const memoImg = visibleMemos.first().locator("img");
    await expect(memoImg).toBeVisible();
    await memoImg.scrollIntoViewIfNeeded();
    await expect
      .poll(() =>
        memoImg.evaluate(
          (img: HTMLImageElement) => img.complete && img.naturalWidth > 0,
        ),
      )
      .toBe(true);

    // Markdown richness & zero comments / detail links
    await expect(page.locator("[data-memos-list] blockquote")).toHaveCount(1);
    await expect(page.locator("iframe.giscus-frame")).toHaveCount(0);
    await expect(page.locator("[data-memos-load-more]")).toBeHidden();
  });

  test("filters memos by tag, persists via URL query, supports card tag pills, and resets with 全部", async ({
    page,
  }) => {
    await page.goto("/memos");

    const allFilter = page.locator('[data-memo-filter="all"]');
    const readingFilter = page.locator('[data-memo-filter="阅读"]');
    const toolFilter = page.locator('[data-memo-filter="工具"]');
    const visibleMemos = page.locator("[data-memo-item]:visible");

    await expect(allFilter).toHaveAttribute("aria-pressed", "true");
    await expect(visibleMemos).toHaveCount(3);

    // Filter by "阅读" (matches newest and oldest memo)
    await readingFilter.click();
    await expect(readingFilter).toHaveAttribute("aria-pressed", "true");
    await expect(allFilter).toHaveAttribute("aria-pressed", "false");
    await expect(visibleMemos).toHaveCount(2);
    await expect(
      page.locator('[data-memo-id="2026-11-28-paper-desk"]'),
    ).toBeVisible();
    await expect(
      page.locator('[data-memo-id="2026-11-19-reading-notes"]'),
    ).toBeVisible();
    await expect(
      page.locator('[data-memo-id="2026-11-24-astro-static-thoughts"]'),
    ).toBeHidden();

    // URL reflects active tag and survives reload
    expect(new URL(page.url()).searchParams.get("tag")).toBe("阅读");
    await page.reload();
    await expect(readingFilter).toHaveAttribute("aria-pressed", "true");
    await expect(visibleMemos).toHaveCount(2);

    // Reset with "全部"
    await allFilter.click();
    await expect(allFilter).toHaveAttribute("aria-pressed", "true");
    await expect(readingFilter).toHaveAttribute("aria-pressed", "false");
    await expect(visibleMemos).toHaveCount(3);
    expect(new URL(page.url()).searchParams.get("tag")).toBeNull();

    // Clicking a tag pill directly inside a memo card activates that tag filter
    await page.locator('[data-memo-tag-trigger="工具"]').first().click();
    await expect(toolFilter).toHaveAttribute("aria-pressed", "true");
    await expect(visibleMemos).toHaveCount(1);
    await expect(
      page.locator('[data-memo-id="2026-11-24-astro-static-thoughts"]'),
    ).toBeVisible();

    // Reset back to "全部"
    await allFilter.click();
    await expect(visibleMemos).toHaveCount(3);
  });

  test("slices timeline by configured page size and loads remaining memos via 加载更多", async ({
    page,
  }) => {
    await page.route(/\/memos\/?(?:\?.*)?$/, async (route) => {
      if (route.request().resourceType() !== "document") {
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

    await page.goto("/memos");

    const visibleMemos = page.locator("[data-memo-item]:visible");
    const loadMoreBtn = page.locator("[data-memos-load-more]");

    // Initial load shows only first 2 memos and exposes 加载更多
    await expect(visibleMemos).toHaveCount(2);
    await expect(
      page.locator('[data-memo-id="2026-11-28-paper-desk"]'),
    ).toBeVisible();
    await expect(
      page.locator('[data-memo-id="2026-11-24-astro-static-thoughts"]'),
    ).toBeVisible();
    await expect(
      page.locator('[data-memo-id="2026-11-19-reading-notes"]'),
    ).toBeHidden();
    await expect(loadMoreBtn).toBeVisible();
    await expect(loadMoreBtn).toContainText("加载更多");
    await expect(loadMoreBtn).toContainText("剩余 1 条");

    // Filtering by tag searches across ALL memos including unrevealed ones
    await page.locator('[data-memo-filter="阅读"]').click();
    await expect(visibleMemos).toHaveCount(2);
    await expect(
      page.locator('[data-memo-id="2026-11-19-reading-notes"]'),
    ).toBeVisible();
    await expect(loadMoreBtn).toBeHidden();

    // Resetting to 全部 restores 2-per-page chunking
    await page.locator('[data-memo-filter="all"]').click();
    await expect(visibleMemos).toHaveCount(2);
    await expect(loadMoreBtn).toBeVisible();

    // Clicking 加载更多 reveals remaining memo and hides the button
    await loadMoreBtn.click();
    await expect(visibleMemos).toHaveCount(3);
    await expect(
      page.locator('[data-memo-id="2026-11-19-reading-notes"]'),
    ).toBeVisible();
    await expect(loadMoreBtn).toBeHidden();
    await expect(page.locator("[data-memos-summary]")).toContainText(
      "已展示全部 3 条动态",
    );
  });
});
