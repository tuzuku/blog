import { expect, test } from "@playwright/test";
import { loadPublishedPosts } from "../helpers/published-posts";

const publishedPosts = loadPublishedPosts();
const codePost = publishedPosts.find((post) => post.hasFencedCode);
const nonMermaidPosts = publishedPosts.filter((post) => !post.hasMermaid);
const mobileCheckUrls = Array.from(
  new Set(
    [
      ...publishedPosts.filter((post) => post.hasTable || post.hasFencedCode),
      ...publishedPosts,
    ]
      .slice(0, 3)
      .map((post) => post.url),
  ),
);

test.describe("Rich Markdown technical writing enhancements", () => {
  test("displays Shiki dual-theme code blocks with language badges, theme switching, and copy feedback", async ({
    browser,
    baseURL,
  }) => {
    test.skip(!codePost, "No published post with fenced code blocks available");
    if (!codePost) return;

    const context = await browser.newContext({
      baseURL,
      colorScheme: "light",
      permissions: ["clipboard-read", "clipboard-write"],
    });
    const page = await context.newPage();

    await page.goto(codePost.url);

    const firstCodeBlock = page.locator("[data-code-block]").first();
    await expect(firstCodeBlock).toBeVisible();
    await expect(firstCodeBlock.locator("[data-code-lang]")).not.toBeEmpty();

    const codePre = firstCodeBlock.locator("pre.astro-code");
    const lightBg = await codePre.evaluate(
      (el) => getComputedStyle(el).backgroundColor,
    );

    await page.locator("[data-theme-toggle]").click();
    await expect(page.locator("html")).toHaveClass(/\bdark\b/);

    const darkBg = await codePre.evaluate(
      (el) => getComputedStyle(el).backgroundColor,
    );
    expect(darkBg).not.toBe(lightBg);

    const copyButton = firstCodeBlock.locator("[data-code-copy]");
    await expect(copyButton).toHaveAccessibleName("复制代码");
    await copyButton.click();

    await expect(firstCodeBlock.getByRole("status")).toHaveText("已复制");
    await expect(copyButton).toHaveAttribute("data-copied", "true");
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      await codePre.textContent(),
    );
    await expect(firstCodeBlock.getByRole("status")).toBeEmpty();
    await page.evaluate(() => {
      Object.defineProperty(navigator, "clipboard", {
        value: {
          writeText: () =>
            Promise.reject(new DOMException("Denied", "NotAllowedError")),
        },
      });
    });
    await copyButton.click();
    await expect(firstCodeBlock.getByRole("status")).toHaveText(
      "复制失败，请手动选择代码",
    );

    await context.close();
  });

  test("keeps mobile viewport overflow-free on published articles", async ({
    browser,
    baseURL,
  }) => {
    for (const urlPath of mobileCheckUrls) {
      const context = await browser.newContext({
        baseURL,
        viewport: { width: 375, height: 812 },
      });
      const page = await context.newPage();

      await page.goto(urlPath);
      const pageFitsViewport = await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth + 1,
      );
      expect(pageFitsViewport).toBe(true);

      await context.close();
    }
  });

  test("makes zero Mermaid network requests on non-Mermaid routes", async ({
    browser,
    baseURL,
  }) => {
    const routesToCheck = [
      "/archive",
      ...nonMermaidPosts.slice(0, 2).map((post) => post.url),
    ];

    for (const urlPath of routesToCheck) {
      const context = await browser.newContext({ baseURL });
      const page = await context.newPage();

      const mermaidRequests: string[] = [];
      page.on("request", (request) => {
        if (/mermaid/i.test(request.url())) {
          mermaidRequests.push(request.url());
        }
      });

      await page.goto(urlPath, { waitUntil: "networkidle" });

      await expect(page.locator("[data-mermaid-diagram]")).toHaveCount(0);
      expect(
        mermaidRequests,
        `Expected zero Mermaid requests on ${urlPath}`,
      ).toEqual([]);

      await context.close();
    }
  });
});
