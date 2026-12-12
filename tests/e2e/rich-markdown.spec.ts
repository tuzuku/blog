import { expect, test } from "@playwright/test";

const SPRING_URL = "/posts/spring-common-annotations";
const STRESS_URL = "/posts/tools-for-managing-stress";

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

    await page.goto(SPRING_URL);

    const javaBlock = page
      .locator('[data-code-block][data-language="java"]')
      .first();
    await expect(javaBlock).toBeVisible();
    await expect(javaBlock.locator("[data-code-lang]")).toHaveText("Java");

    const yamlBlock = page
      .locator('[data-code-block][data-language="yaml"]')
      .first();
    await expect(yamlBlock).toBeVisible();
    await expect(yamlBlock.locator("[data-code-lang]")).toHaveText("YAML");

    const javaPre = javaBlock.locator("pre.astro-code");
    const lightBg = await javaPre.evaluate(
      (el) => getComputedStyle(el).backgroundColor,
    );

    await page.locator("[data-theme-toggle]").click();
    await expect(page.locator("html")).toHaveClass(/\bdark\b/);

    const darkBg = await javaPre.evaluate(
      (el) => getComputedStyle(el).backgroundColor,
    );
    expect(darkBg).not.toBe(lightBg);

    const copyButton = javaBlock.locator("[data-code-copy]");
    await expect(copyButton).toContainText("复制");
    await copyButton.click();

    await expect(copyButton).toContainText("已复制");
    await expect(copyButton).toHaveAttribute("data-copied", "true");
    await expect(copyButton).toHaveAttribute("aria-label", "已复制代码");

    await context.close();
  });

  test("keeps mobile viewport overflow-free on articles containing tables and code blocks", async ({
    browser,
    baseURL,
  }) => {
    for (const urlPath of [STRESS_URL, SPRING_URL]) {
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
    for (const urlPath of ["/archive", STRESS_URL, SPRING_URL]) {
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
