import { expect, test } from "@playwright/test";

const SHOWCASE_URL = "/posts/technical-writing-showcase";
const DEMO_POST_1_URL = "/posts/editorial-paper-writing";

test.describe("Rich Markdown technical writing enhancements", () => {
  test("displays Shiki dual-theme code blocks with language badges, theme switching, and copy feedback", async ({
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext({
      baseURL,
      colorScheme: "light",
      permissions: ["clipboard-read", "clipboard-write"],
    });
    const page = await context.newPage();

    await page.goto(SHOWCASE_URL);

    const tsBlock = page
      .locator('[data-code-block][data-language="ts"]')
      .first();
    await expect(tsBlock).toBeVisible();
    await expect(tsBlock.locator("[data-code-lang]")).toHaveText("TypeScript");

    const bashBlock = page
      .locator('[data-code-block][data-language="bash"]')
      .first();
    await expect(bashBlock).toBeVisible();
    await expect(bashBlock.locator("[data-code-lang]")).toHaveText("Bash");

    // Verify Shiki dual-theme computed colors switch when toggling dark mode
    const tsPre = tsBlock.locator("pre.astro-code");
    const lightBg = await tsPre.evaluate(
      (el) => getComputedStyle(el).backgroundColor,
    );

    await page.locator("[data-theme-toggle]").click();
    await expect(page.locator("html")).toHaveClass(/\bdark\b/);

    const darkBg = await tsPre.evaluate(
      (el) => getComputedStyle(el).backgroundColor,
    );
    expect(darkBg).not.toBe(lightBg);

    // Click copy button and verify accessible copied feedback
    const copyButton = tsBlock.locator("[data-code-copy]");
    await expect(copyButton).toContainText("复制");
    await copyButton.click();

    await expect(copyButton).toContainText("已复制");
    await expect(copyButton).toHaveAttribute("data-copied", "true");
    await expect(copyButton).toHaveAttribute("aria-label", "已复制代码");

    await context.close();
  });

  test("renders all 5 semantic Callouts with distinct visual accents in both light and dark modes", async ({
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext({ baseURL, colorScheme: "light" });
    const page = await context.newPage();

    await page.goto(SHOWCASE_URL);

    const types = ["note", "tip", "important", "warning", "caution"] as const;

    const readBorderColors = async () => {
      const colors: string[] = [];
      for (const type of types) {
        const callout = page.locator(`aside[data-callout="${type}"]`).first();
        await expect(callout).toBeVisible();
        const borderColor = await callout.evaluate(
          (el) => getComputedStyle(el).borderLeftColor,
        );
        colors.push(borderColor);
      }
      return colors;
    };

    const lightColors = await readBorderColors();
    expect(new Set(lightColors).size).toBe(5);

    await page.locator("[data-theme-toggle]").click();
    await expect(page.locator("html")).toHaveClass(/\bdark\b/);

    const darkColors = await readBorderColors();
    expect(new Set(darkColors).size).toBe(5);
    expect(darkColors).not.toEqual(lightColors);

    await context.close();
  });

  test("renders inline and wide display KaTeX formulas without overflowing mobile viewport", async ({
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext({
      baseURL,
      viewport: { width: 375, height: 812 },
    });
    const page = await context.newPage();

    await page.goto(SHOWCASE_URL);

    const inlineMath = page.locator(".prose .katex").first();
    await expect(inlineMath).toBeVisible();

    const displayMath = page.locator(".prose .katex-display").first();
    await expect(displayMath).toBeVisible();

    const overflowX = await displayMath.evaluate(
      (el) => getComputedStyle(el).overflowX,
    );
    expect(overflowX).toBe("auto");

    const pageFitsViewport = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 1,
    );
    expect(pageFitsViewport).toBe(true);

    await context.close();
  });

  test("lazily renders Mermaid SVGs on showcase post and re-renders when toggling dark/light theme", async ({
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext({ baseURL, colorScheme: "light" });
    const page = await context.newPage();

    const requestedUrls: string[] = [];
    page.on("request", (request) => {
      requestedUrls.push(request.url());
    });

    await page.goto(SHOWCASE_URL);

    const diagrams = page.locator("[data-mermaid-diagram]");
    await expect(diagrams).toHaveCount(2);

    // Wait for both Mermaid diagrams to render SVG in light theme
    const firstDiagram = diagrams.nth(0);
    const secondDiagram = diagrams.nth(1);

    await expect(firstDiagram).toHaveAttribute("data-mermaid-rendered", "true");
    await expect(firstDiagram).toHaveAttribute("data-mermaid-theme", "light");
    await expect(secondDiagram).toHaveAttribute(
      "data-mermaid-rendered",
      "true",
    );
    await expect(secondDiagram).toHaveAttribute("data-mermaid-theme", "light");

    await expect(firstDiagram.locator("svg")).toBeVisible();
    await expect(secondDiagram.locator("svg")).toBeVisible();

    // Confirm Mermaid was loaded from same-origin local assets, never external CDN
    const mermaidRequests = requestedUrls.filter((url) => /mermaid/i.test(url));
    expect(mermaidRequests.length).toBeGreaterThanOrEqual(1);
    for (const url of mermaidRequests) {
      expect(url).toContain("/_astro/");
      expect(url).not.toMatch(/cdn\.jsdelivr\.net|unpkg\.com/i);
    }

    const lightSvgMarkup = await firstDiagram.locator("svg").innerHTML();

    // Toggle to dark mode and verify Mermaid re-renders cleanly with dark theme
    await page.locator("[data-theme-toggle]").click();
    await expect(page.locator("html")).toHaveClass(/\bdark\b/);

    await expect(firstDiagram).toHaveAttribute("data-mermaid-theme", "dark");
    await expect(secondDiagram).toHaveAttribute("data-mermaid-theme", "dark");
    await expect(firstDiagram.locator("svg")).toBeVisible();
    await expect(secondDiagram.locator("svg")).toBeVisible();

    const darkSvgMarkup = await firstDiagram.locator("svg").innerHTML();
    expect(darkSvgMarkup).not.toBe(lightSvgMarkup);

    await context.close();
  });

  test("makes zero Mermaid network requests on /about and Demo Post #1", async ({
    browser,
    baseURL,
  }) => {
    for (const urlPath of ["/about", DEMO_POST_1_URL]) {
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

  test("opens native image lightbox on click with caption and closes via ESC, backdrop click, and close button", async ({
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext({
      baseURL,
      viewport: { width: 1280, height: 800 },
    });
    const page = await context.newPage();

    await page.goto(SHOWCASE_URL);

    const proseImg = page.locator("article .prose img").first();
    await expect(proseImg).toBeVisible();

    const dialog = page.locator("dialog[data-image-lightbox]");

    // 1. Open on click, verify image & caption, close on ESC
    await proseImg.click();
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAttribute("open", "");
    await expect(dialog.locator("[data-lightbox-caption]")).toContainText(
      "静态博客技术写作渲染管线示意",
    );

    const lightboxImg = dialog.locator("[data-lightbox-image]");
    await expect(lightboxImg).toBeVisible();
    const naturalWidth = await lightboxImg.evaluate(
      (img: HTMLImageElement) => img.naturalWidth,
    );
    expect(naturalWidth).toBeGreaterThan(0);

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();

    // 2. Open again and close via backdrop click outside dialog box
    await proseImg.click();
    await expect(dialog).toBeVisible();
    await page.mouse.click(5, 5);
    await expect(dialog).toBeHidden();

    // 3. Open again and close via close button
    await proseImg.click();
    await expect(dialog).toBeVisible();
    await dialog.locator("[data-lightbox-close]").click();
    await expect(dialog).toBeHidden();

    await context.close();
  });
});
