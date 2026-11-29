import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { loadSiteConfig } from "../../src/lib/site-config";

const distDir = path.resolve(process.cwd(), "dist");

function readDistHtml(relativePath: string): string {
  const fullPath = path.join(distDir, relativePath);
  expect(
    existsSync(fullPath),
    `Expected built file ${relativePath} to exist in dist/ (run "pnpm build" first)`,
  ).toBe(true);
  return readFileSync(fullPath, "utf-8");
}

function extractMain(html: string): string {
  const match = html.match(/<main[^>]*>([\s\S]*?)<\/main>/i);
  expect(match).not.toBeNull();
  return match?.[1] ?? "";
}

describe("static build output: /memos timeline page", () => {
  const siteConfig = loadSiteConfig();

  it("builds /memos with zh-CN language, canonical URL, active nav link, and zero UI framework runtimes", () => {
    const html = readDistHtml("memos/index.html");

    expect(html).toMatch(/<html[^>]*\blang="zh-CN"/);
    expect(html).toContain(`<title>动态 · ${siteConfig.title}</title>`);

    const canonicalMatch = html.match(/<link rel="canonical" href="([^"]+)">/);
    expect(canonicalMatch).not.toBeNull();
    expect(canonicalMatch?.[1]?.replace(/\/$/, "")).toBe(
      new URL("/memos", siteConfig.siteUrl).href.replace(/\/$/, ""),
    );

    expect(html).toMatch(/<a[^>]*href="\/memos"[^>]*aria-current="page"/);
    expect(html).not.toMatch(/react-dom|preact|svelte|vue/i);
  });

  it("renders all 3 untitled demo memos in strict reverse-chronological order with rich Markdown", () => {
    const html = readDistHtml("memos/index.html");
    const main = extractMain(html);

    const memoItems = Array.from(
      main.matchAll(
        /<article\b[^>]*data-memo-card[^>]*>([\s\S]*?)<\/article>/g,
      ),
    );
    expect(memoItems).toHaveLength(3);

    const timestamps = memoItems.map((match) => {
      const timeMatch = match[1]?.match(/<time\b[^>]*datetime="([^"]+)"/);
      expect(timeMatch).not.toBeNull();
      return Date.parse(timeMatch?.[1] ?? "");
    });

    expect(timestamps[0]).toBeGreaterThan(timestamps[1] ?? 0);
    expect(timestamps[1]).toBeGreaterThan(timestamps[2] ?? 0);

    // Memos are untitled microblog updates (no h1/h2/h3 titles inside cards)
    for (const match of memoItems) {
      expect(match[1]).not.toMatch(/<h[1-3]\b/);
    }

    // Markdown features rendered across the 3 demo memos
    expect(main).toMatch(/<blockquote[\s>]/);
    expect(main).toMatch(/<code[\s>]/);
    expect(main).toMatch(/<strong[\s>]/);
    expect(main).toMatch(/<ul[\s>][\s\S]*?<li[\s>]/);
    expect(main).toMatch(/<a\b[^>]*href="\/about"/);
  });

  it("optimizes co-located local memo images via Astro Assets into dist/_astro/", () => {
    const html = readDistHtml("memos/index.html");
    const main = extractMain(html);

    const imgMatch = main.match(/<img\b[^>]*src="(\/_astro\/[^"]+)"[^>]*>/);
    expect(imgMatch).not.toBeNull();

    const imgTag = imgMatch?.[0] ?? "";
    const assetSrc = imgMatch?.[1] ?? "";
    expect(imgTag).toMatch(/\balt="[^"]+"/);
    expect(imgTag).toMatch(/\bwidth="\d+"/);
    expect(imgTag).toMatch(/\bheight="\d+"/);

    const assetFile = path.join(distDir, assetSrc.replace(/^\//, ""));
    expect(
      existsSync(assetFile),
      `Expected optimized asset ${assetSrc} to exist in dist/`,
    ).toBe(true);
  });

  it("exposes tag filter controls (with 全部 reset) and YAML-configured pagination page size", () => {
    const html = readDistHtml("memos/index.html");
    const main = extractMain(html);

    expect(main).toContain(
      `data-page-size="${siteConfig.pagination.memosPerPage}"`,
    );
    expect(main).toMatch(
      /<button\b[^>]*data-memo-filter="all"[^>]*aria-pressed="true"[^>]*>[\s\S]*?全部[\s\S]*?<\/button>/,
    );

    for (const tag of ["阅读", "工程", "日常", "工具"]) {
      expect(main).toContain(`data-memo-filter="${tag}"`);
    }

    expect(main).toMatch(/<button\b[^>]*data-memos-load-more/);
  });

  it("generates zero individual memo detail routes and zero comment sections", () => {
    const memosDir = path.join(distDir, "memos");
    expect(existsSync(memosDir)).toBe(true);

    const entries = readdirSync(memosDir);
    expect(entries).toEqual(["index.html"]);

    const html = readDistHtml("memos/index.html");
    expect(html).not.toMatch(/href="\/memos\/[^"?#]/);
    expect(html).not.toMatch(/giscus/i);
    expect(html).not.toMatch(/data-comments/i);
  });
});

describe("static build output: homepage recent memos preview", () => {
  const siteConfig = loadSiteConfig();

  it("renders the 最近动态 preview section after author intro with up to homeMemosCount latest memos and a 查看全部 link to /memos", () => {
    const html = readDistHtml("index.html");
    const main = extractMain(html);

    const authorIndex = main.indexOf('id="author-intro-heading"');
    const memosHeadingIndex = main.indexOf('id="recent-memos-heading"');
    expect(authorIndex).toBeGreaterThan(-1);
    expect(memosHeadingIndex).toBeGreaterThan(authorIndex);

    const previewSectionMatch = main.match(
      /<section\b[^>]*aria-labelledby="recent-memos-heading"[^>]*>([\s\S]*?)<\/section>/,
    );
    expect(previewSectionMatch).not.toBeNull();
    const previewHtml = previewSectionMatch?.[1] ?? "";

    expect(previewHtml).toMatch(/<h2[^>]*>[\s\S]*?最近动态[\s\S]*?<\/h2>/);
    expect(previewHtml).toMatch(
      /<a\b[^>]*href="\/memos"[^>]*>[\s\S]*?查看全部[\s\S]*?<\/a>/,
    );

    const previewCards = Array.from(
      previewHtml.matchAll(
        /<article\b[^>]*data-home-memo-card[^>]*>([\s\S]*?)<\/article>/g,
      ),
    );
    const expectedCount = Math.min(3, siteConfig.pagination.homeMemosCount);
    expect(previewCards).toHaveLength(expectedCount);

    const timestamps = previewCards.map((match) => {
      const timeMatch = match[1]?.match(/<time\b[^>]*datetime="([^"]+)"/);
      expect(timeMatch).not.toBeNull();
      return Date.parse(timeMatch?.[1] ?? "");
    });
    for (let i = 1; i < timestamps.length; i += 1) {
      expect(timestamps[i - 1]).toBeGreaterThan(timestamps[i] ?? 0);
    }

    // No single-memo detail links or comment sections in preview
    expect(previewHtml).not.toMatch(/href="\/memos\/[^"?#]/);
    expect(previewHtml).not.toMatch(/giscus/i);
  });
});
