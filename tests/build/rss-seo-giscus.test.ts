import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { loadSiteConfig } from "../../src/lib/site-config";
import { DIST_DIR as distDir, readDistHtml as readDistFile } from "./helpers";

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

function decodeXmlEntities(xmlText: string): string {
  return xmlText
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'")
    .replaceAll("&apos;", "'")
    .replaceAll("&amp;", "&");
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

const STRESS_POST_SLUG = "tools-for-managing-stress";
const STRESS_POST_TITLE = "管理压力和焦虑的工具 | Huberman Lab Essentials";
const STRESS_POST_DESC =
  "整理自 Huberman Lab Essentials，拆解交感与副交感神经机制、生理性叹气及短中长期压力的应对工具。";
const FOMO_POST_SLUG = "my-fomo";
const SPRING_POST_SLUG = "spring-common-annotations";
const SPRING_POST_TITLE = "Spring 常用注解总结";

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

  it("emits article Open Graph metadata, tags, dates, and fallback default OG image on /posts/tools-for-managing-stress", () => {
    const html = readDistFile(`posts/${STRESS_POST_SLUG}/index.html`);
    const expectedPostUrl = new URL(
      `/posts/${STRESS_POST_SLUG}`,
      siteConfig.siteUrl,
    ).href;

    expect(getMetaContent(html, "property", "og:type")).toBe("article");
    expect(getMetaContent(html, "property", "og:title")).toBe(
      STRESS_POST_TITLE,
    );
    expect(getMetaContent(html, "property", "og:description")).toBe(
      STRESS_POST_DESC,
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
      "2026-08-03T12:21:24.000Z",
    );
    expect(getAllMetaContents(html, "property", "article:tag")).toEqual([
      "压力",
      "Andrew Huberman",
    ]);

    expect(getMetaContent(html, "name", "twitter:card")).toBe(
      "summary_large_image",
    );
    expect(getMetaContent(html, "name", "twitter:title")).toBe(
      STRESS_POST_TITLE,
    );
    expect(getMetaContent(html, "name", "twitter:description")).toBe(
      STRESS_POST_DESC,
    );
    expect(getMetaContent(html, "name", "twitter:image")).toBe(
      expectedDefaultOgUrl,
    );
  });
});

describe("static build output: Sitemap", () => {
  const siteConfig = loadSiteConfig();
  const baseOrigin = siteConfig.siteUrl.replace(/\/$/, "");

  it("generates sitemap-index.xml and sitemap-0.xml referencing siteUrl with all published pages", () => {
    const indexXml = readDistFile("sitemap-index.xml");
    expect(indexXml).toContain("<sitemapindex");
    expect(indexXml).toContain(`<loc>${baseOrigin}/sitemap-0.xml</loc>`);

    const sitemapXml = readDistFile("sitemap-0.xml");
    expect(sitemapXml).toContain("<urlset");
    expect(sitemapXml).toContain(`<loc>${baseOrigin}/</loc>`);
    expect(sitemapXml).toContain(`<loc>${baseOrigin}/archive/</loc>`);
    expect(sitemapXml).toContain(
      `<loc>${baseOrigin}/posts/${STRESS_POST_SLUG}/</loc>`,
    );
    expect(sitemapXml).toContain(
      `<loc>${baseOrigin}/posts/${FOMO_POST_SLUG}/</loc>`,
    );
    expect(sitemapXml).toContain(
      `<loc>${baseOrigin}/posts/${SPRING_POST_SLUG}/</loc>`,
    );
  });
});

describe("static build output: full-content /rss.xml", () => {
  const siteConfig = loadSiteConfig();
  const baseOrigin = siteConfig.siteUrl.replace(/\/$/, "");

  it("outputs valid RSS 2.0 XML with full HTML post content in newest-first order", () => {
    const xml = readDistFile("rss.xml");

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

    const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(
      (match) => match[1] ?? "",
    );
    expect(items.length).toBeGreaterThanOrEqual(3);

    const itemDates = items.map((item) => {
      const pubDateMatch = item.match(/<pubDate>([^<]+)<\/pubDate>/);
      expect(pubDateMatch).not.toBeNull();
      return Date.parse(pubDateMatch?.[1] ?? "");
    });
    for (let i = 1; i < itemDates.length; i += 1) {
      expect(itemDates[i - 1]).toBeGreaterThanOrEqual(itemDates[i] ?? 0);
    }

    const stressItem = items.find((item) =>
      item.includes(`<link>${baseOrigin}/posts/${STRESS_POST_SLUG}/</link>`),
    );
    const springItem = items.find((item) =>
      item.includes(`<link>${baseOrigin}/posts/${SPRING_POST_SLUG}/</link>`),
    );
    expect(stressItem).toBeDefined();
    expect(springItem).toBeDefined();
    if (!stressItem || !springItem) {
      throw new Error("Expected published posts in /rss.xml");
    }

    expect(items.indexOf(stressItem)).toBeLessThan(items.indexOf(springItem));
    expect(stressItem).toContain(`<title>${STRESS_POST_TITLE}</title>`);
    expect(stressItem).toContain(
      `<description>${STRESS_POST_DESC}</description>`,
    );
    expect(stressItem).toContain("生理性叹气");
    expect(stressItem).not.toContain("&lt;script");

    // RSS strips interactive code-copy UI chrome while keeping clean <pre><code> blocks
    const springContentMatch = springItem.match(
      /<content:encoded>([\s\S]*?)<\/content:encoded>/,
    );
    expect(springContentMatch).not.toBeNull();
    const springDecodedHtml = decodeXmlEntities(springContentMatch?.[1] ?? "");
    expect(springItem).toContain(`<title>${SPRING_POST_TITLE}</title>`);
    expect(springDecodedHtml).not.toContain("code-block-header");
    expect(springDecodedHtml).not.toContain("code-block-lang");
    expect(springDecodedHtml).not.toContain("code-copy-button");
    expect(springDecodedHtml).not.toMatch(/>\s*复制\s*</);
    expect(springDecodedHtml).toMatch(/<pre\b[^>]*>\s*<code\b[^>]*>/);
    expect(springDecodedHtml).toContain("UserServiceImpl");
  });
});

describe("static build output: Giscus comments", () => {
  const siteConfig = loadSiteConfig();

  it("renders zero Giscus containers or script tags on post detail pages when Giscus is unconfigured", () => {
    expect(siteConfig.giscus.enabled).toBe(false);

    const html = readDistFile(`posts/${STRESS_POST_SLUG}/index.html`);
    expect(html).not.toContain("giscus.app");
    expect(html).not.toContain("data-giscus-section");
    expect(html).not.toContain("data-giscus-container");
    expect(html).not.toContain("giscus-frame");
  });
});
