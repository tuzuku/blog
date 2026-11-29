import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { loadSiteConfig } from "../../src/lib/site-config";

const distDir = path.resolve(process.cwd(), "dist");

function readDistFile(relativePath: string): string {
  const fullPath = path.join(distDir, relativePath);
  expect(
    existsSync(fullPath),
    `Expected built file ${relativePath} to exist in dist/ (run "pnpm build" first)`,
  ).toBe(true);
  return readFileSync(fullPath, "utf-8");
}

function getMetaContent(
  html: string,
  attr: "name" | "property",
  key: string,
): string | null {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const forward = new RegExp(
    `<meta[^>]*\\b${attr}="${escaped}"[^>]*\\bcontent="([^"]*)"[^>]*>`,
    "i",
  );
  const reverse = new RegExp(
    `<meta[^>]*\\bcontent="([^"]*)"[^>]*\\b${attr}="${escaped}"[^>]*>`,
    "i",
  );
  return html.match(forward)?.[1] ?? html.match(reverse)?.[1] ?? null;
}

function getAllMetaContents(
  html: string,
  attr: "name" | "property",
  key: string,
): string[] {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const tagRegex = new RegExp(`<meta[^>]*\\b${attr}="${escaped}"[^>]*>`, "gi");
  const matches = html.match(tagRegex) ?? [];
  return matches
    .map((tag) => tag.match(/\bcontent="([^"]*)"/i)?.[1] ?? "")
    .filter((value) => value.length > 0);
}

const DEMO_POST_SLUG = "editorial-paper-writing";
const DEMO_POST_TITLE = "用温暖纸张风搭建纯静态中文技术博客";
const DEMO_POST_DESC =
  "从排版行宽、亮暗双色系统、内容目录结构到本地图片管线，记录这座纯静态博客的基础写作与阅读设计。";
const DRAFT_POST_SLUG = "draft-writing-template";

describe("static build output: SEO, Open Graph, Twitter Cards & default OG asset", () => {
  const siteConfig = loadSiteConfig();
  const expectedDefaultOgUrl = new URL(
    siteConfig.defaultOgImage,
    siteConfig.siteUrl,
  ).href;

  it("ships the default OG image declared in site.config.yml as a real valid PNG in dist/", () => {
    expect(siteConfig.defaultOgImage).toMatch(/\.png$/i);
    const relativeAsset = siteConfig.defaultOgImage.replace(/^\//, "");
    const assetPath = path.join(distDir, relativeAsset);
    expect(
      existsSync(assetPath),
      `Expected default OG asset ${relativeAsset} in dist/`,
    ).toBe(true);

    const bytes = readFileSync(assetPath);
    // PNG magic signature: 89 50 4E 47 0D 0A 1A 0A
    expect(bytes.subarray(0, 8)).toEqual(
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    );
    expect(bytes.length).toBeGreaterThan(1000);
  });

  it("emits complete canonical, Open Graph, Twitter Card, RSS alternate, and sitemap links on /", () => {
    const html = readDistFile("index.html");
    const expectedCanonical = new URL("/", siteConfig.siteUrl).href;
    const expectedRssUrl = new URL("/rss.xml", siteConfig.siteUrl).href;

    expect(html).toContain(
      `<link rel="canonical" href="${expectedCanonical}">`,
    );
    expect(html).toContain('<link rel="sitemap" href="/sitemap-index.xml">');
    expect(html).toMatch(
      new RegExp(
        `<link[^>]*rel="alternate"[^>]*type="application/rss\\+xml"[^>]*href="${expectedRssUrl.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"`,
      ),
    );

    expect(getMetaContent(html, "name", "description")).toBe(
      siteConfig.description,
    );
    expect(getMetaContent(html, "property", "og:type")).toBe("website");
    expect(getMetaContent(html, "property", "og:title")).toBe(siteConfig.title);
    expect(getMetaContent(html, "property", "og:description")).toBe(
      siteConfig.description,
    );
    expect(getMetaContent(html, "property", "og:url")).toBe(expectedCanonical);
    expect(getMetaContent(html, "property", "og:site_name")).toBe(
      siteConfig.title,
    );
    expect(getMetaContent(html, "property", "og:locale")).toBe("zh_CN");
    expect(getMetaContent(html, "property", "og:image")).toBe(
      expectedDefaultOgUrl,
    );

    expect(getMetaContent(html, "name", "twitter:card")).toBe(
      "summary_large_image",
    );
    expect(getMetaContent(html, "name", "twitter:title")).toBe(
      siteConfig.title,
    );
    expect(getMetaContent(html, "name", "twitter:description")).toBe(
      siteConfig.description,
    );
    expect(getMetaContent(html, "name", "twitter:image")).toBe(
      expectedDefaultOgUrl,
    );

    expect(
      getMetaContent(html, "property", "article:published_time"),
    ).toBeNull();
  });

  it("emits article Open Graph metadata, tags, dates, and fallback default OG image on /posts/editorial-paper-writing", () => {
    const html = readDistFile(`posts/${DEMO_POST_SLUG}/index.html`);
    const expectedPostUrl = new URL(
      `/posts/${DEMO_POST_SLUG}`,
      siteConfig.siteUrl,
    ).href;

    expect(getMetaContent(html, "property", "og:type")).toBe("article");
    expect(getMetaContent(html, "property", "og:title")).toBe(DEMO_POST_TITLE);
    expect(getMetaContent(html, "property", "og:description")).toBe(
      DEMO_POST_DESC,
    );
    expect(getMetaContent(html, "property", "og:url")?.replace(/\/$/, "")).toBe(
      expectedPostUrl.replace(/\/$/, ""),
    );
    expect(getMetaContent(html, "property", "og:site_name")).toBe(
      siteConfig.title,
    );
    expect(getMetaContent(html, "property", "og:locale")).toBe("zh_CN");
    expect(getMetaContent(html, "property", "og:image")).toBe(
      expectedDefaultOgUrl,
    );

    expect(getMetaContent(html, "property", "article:published_time")).toBe(
      "2026-03-15T00:00:00.000Z",
    );
    expect(getMetaContent(html, "property", "article:modified_time")).toBe(
      "2026-03-20T00:00:00.000Z",
    );
    expect(getAllMetaContents(html, "property", "article:tag")).toEqual([
      "Astro",
      "排版",
      "静态博客",
    ]);

    expect(getMetaContent(html, "name", "twitter:card")).toBe(
      "summary_large_image",
    );
    expect(getMetaContent(html, "name", "twitter:title")).toBe(DEMO_POST_TITLE);
    expect(getMetaContent(html, "name", "twitter:description")).toBe(
      DEMO_POST_DESC,
    );
    expect(getMetaContent(html, "name", "twitter:image")).toBe(
      expectedDefaultOgUrl,
    );
  });
});

describe("static build output: Sitemap", () => {
  const siteConfig = loadSiteConfig();
  const baseOrigin = siteConfig.siteUrl.replace(/\/$/, "");

  it("generates sitemap-index.xml and sitemap-0.xml referencing siteUrl with published pages and no drafts", () => {
    const indexXml = readDistFile("sitemap-index.xml");
    expect(indexXml).toContain("<sitemapindex");
    expect(indexXml).toContain(`<loc>${baseOrigin}/sitemap-0.xml</loc>`);

    const sitemapXml = readDistFile("sitemap-0.xml");
    expect(sitemapXml).toContain("<urlset");
    expect(sitemapXml).toContain(`<loc>${baseOrigin}/</loc>`);
    expect(sitemapXml).toContain(`<loc>${baseOrigin}/about/</loc>`);
    expect(sitemapXml).toContain(`<loc>${baseOrigin}/memos/</loc>`);
    expect(sitemapXml).toContain(`<loc>${baseOrigin}/posts/</loc>`);
    expect(sitemapXml).toContain(
      `<loc>${baseOrigin}/posts/${DEMO_POST_SLUG}/</loc>`,
    );
    expect(sitemapXml).not.toContain(DRAFT_POST_SLUG);
  });
});

describe("static build output: full-content /rss.xml", () => {
  const siteConfig = loadSiteConfig();
  const baseOrigin = siteConfig.siteUrl.replace(/\/$/, "");

  it("outputs valid RSS 2.0 XML with full HTML post content and strictly excludes drafts and memos", () => {
    const xml = readDistFile("rss.xml");

    // Valid RSS 2.0 XML root, content namespace, and channel metadata
    expect(xml).toMatch(/^<\?xml version="1\.0" encoding="UTF-8"\?>/);
    expect(xml).toMatch(
      /<rss[^>]*version="2\.0"[^>]*xmlns:content="http:\/\/purl\.org\/rss\/1\.0\/modules\/content\/"/,
    );
    expect(xml).toContain(`<title>${siteConfig.title}</title>`);
    expect(xml).toContain(
      `<description>${siteConfig.description}</description>`,
    );
    expect(xml).toContain(`<link>${baseOrigin}/</link>`);
    expect(xml).toContain(`<language>${siteConfig.lang}</language>`);

    // Published demo post entry metadata
    expect(xml).toContain(`<title>${DEMO_POST_TITLE}</title>`);
    expect(xml).toContain(
      `<link>${baseOrigin}/posts/${DEMO_POST_SLUG}/</link>`,
    );
    expect(xml).toContain(`<description>${DEMO_POST_DESC}</description>`);
    expect(xml).toContain("<pubDate>Sun, 15 Mar 2026 00:00:00 GMT</pubDate>");

    // Full post content inside <content:encoded> with absolute image URL
    const contentMatch = xml.match(
      /<content:encoded>([\s\S]*?)<\/content:encoded>/,
    );
    expect(
      contentMatch,
      "Expected <content:encoded> with full post HTML in /rss.xml",
    ).not.toBeNull();
    const encodedContent = contentMatch?.[1] ?? "";
    expect(encodedContent).toContain("为什么选择温暖纸张风");
    expect(encodedContent).toContain("本地图片同仓托管");
    expect(encodedContent).toContain(`${baseOrigin}/_astro/editorial-layout`);
    expect(encodedContent).not.toContain('src="/_astro/');
    expect(encodedContent).not.toContain("&lt;script");

    // Strictly excludes draft posts
    expect(xml).not.toContain(DRAFT_POST_SLUG);
    expect(xml).not.toContain("草稿写作模板");

    // Strictly excludes Memos
    expect(xml).not.toContain("晚上把书桌重新收拾了一遍");
    expect(xml).not.toContain("2026-11-28-paper-desk");
    expect(xml).not.toContain("2026-11-24-astro-static-thoughts");
    expect(xml).not.toContain("paper-notes");
  });
});

describe("static build output: Giscus comments", () => {
  const siteConfig = loadSiteConfig();

  it("renders zero Giscus containers or script tags on post detail pages when Giscus is unconfigured", () => {
    expect(siteConfig.giscus.enabled).toBe(false);

    const html = readDistFile(`posts/${DEMO_POST_SLUG}/index.html`);
    expect(html).not.toContain("giscus.app");
    expect(html).not.toContain("data-giscus-section");
    expect(html).not.toContain("data-giscus-container");
    expect(html).not.toContain("giscus-frame");
  });
});
