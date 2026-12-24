import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { loadSiteConfig } from "../../src/lib/site-config";
import {
  escapeHtml,
  loadPublishedPosts,
  loadPublishedPostsByDateDesc,
} from "../helpers/published-posts";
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
  const raw = html.match(forward)?.[1] ?? html.match(reverse)?.[1] ?? null;
  return raw !== null ? decodeXmlEntities(raw) : null;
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
    .map((tag) =>
      decodeXmlEntities(tag.match(/\bcontent="([^"]*)"/i)?.[1] ?? ""),
    )
    .filter((value) => value.length > 0);
}

describe("static build output: SEO, Open Graph, Twitter Cards & default OG asset", () => {
  const siteConfig = loadSiteConfig();
  const publishedPosts = loadPublishedPosts();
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

  it("emits complete article Open Graph metadata, tags, dates, and OG image on every published post", () => {
    expect(publishedPosts.length).toBeGreaterThanOrEqual(1);

    for (const post of publishedPosts) {
      const html = readDistFile(post.distHtmlPath);
      const expectedPostUrl = new URL(post.url, siteConfig.siteUrl).href;

      expect(getMetaContent(html, "property", "og:type")).toBe("article");
      expect(getMetaContent(html, "property", "og:title")).toBe(
        post.data.title,
      );
      expect(getMetaContent(html, "property", "og:description")).toBe(
        post.data.description,
      );
      expect(
        getMetaContent(html, "property", "og:url")?.replace(/\/$/, ""),
      ).toBe(expectedPostUrl.replace(/\/$/, ""));
      expect(getMetaContent(html, "property", "og:site_name")).toBe(
        siteConfig.title,
      );
      expect(getMetaContent(html, "property", "og:locale")).toBe("zh_CN");

      const ogImage = getMetaContent(html, "property", "og:image");
      if (post.data.cover) {
        expect(ogImage).toMatch(/^https?:\/\//);
      } else {
        expect(ogImage).toBe(expectedDefaultOgUrl);
      }

      expect(getMetaContent(html, "property", "article:published_time")).toBe(
        post.data.pubDate.toISOString(),
      );
      expect(getAllMetaContents(html, "property", "article:tag")).toEqual(
        post.data.tags,
      );

      expect(getMetaContent(html, "name", "twitter:card")).toBe(
        "summary_large_image",
      );
      expect(getMetaContent(html, "name", "twitter:title")).toBe(
        post.data.title,
      );
      expect(getMetaContent(html, "name", "twitter:description")).toBe(
        post.data.description,
      );
      expect(getMetaContent(html, "name", "twitter:image")).toBe(ogImage);
    }
  });
});

describe("static build output: Sitemap", () => {
  const siteConfig = loadSiteConfig();
  const publishedPosts = loadPublishedPosts();
  const baseOrigin = siteConfig.siteUrl.replace(/\/$/, "");

  it("generates sitemap-index.xml and sitemap-0.xml referencing siteUrl with all published pages", () => {
    const indexXml = readDistFile("sitemap-index.xml");
    expect(indexXml).toContain("<sitemapindex");
    expect(indexXml).toContain(`<loc>${baseOrigin}/sitemap-0.xml</loc>`);

    const sitemapXml = readDistFile("sitemap-0.xml");
    expect(sitemapXml).toContain("<urlset");
    expect(sitemapXml).toContain(`<loc>${baseOrigin}/</loc>`);
    expect(sitemapXml).toContain(`<loc>${baseOrigin}/about</loc>`);
    expect(sitemapXml).toContain(`<loc>${baseOrigin}/archive</loc>`);

    for (const post of publishedPosts) {
      expect(sitemapXml).toContain(`<loc>${baseOrigin}${post.url}</loc>`);
    }
  });

  it("generates /robots.txt pointing to sitemap-index.xml and ships Cloudflare Pages _headers", () => {
    const robotsTxt = readDistFile("robots.txt");
    expect(robotsTxt).toContain("User-agent: *");
    expect(robotsTxt).toContain(`Sitemap: ${baseOrigin}/sitemap-index.xml`);

    const headers = readDistFile("_headers");
    expect(headers).toContain("X-Content-Type-Options: nosniff");
    expect(headers).toContain("/_astro/*");
    expect(headers).toContain("immutable");
    expect(headers).toContain("/pagefind/pagefind-entry.json");
  });
});

describe("static build output: full-content /rss.xml", () => {
  const siteConfig = loadSiteConfig();
  const postsByDateDesc = loadPublishedPostsByDateDesc();
  const baseOrigin = siteConfig.siteUrl.replace(/\/$/, "");

  it("outputs valid RSS 2.0 XML with full HTML post content in newest-first order", () => {
    const xml = readDistFile("rss.xml");

    expect(xml).toMatch(/^<\?xml version="1\.0" encoding="UTF-8"\?>/);
    expect(xml).toMatch(
      /<rss[^>]*version="2\.0"[^>]*xmlns:content="http:\/\/purl\.org\/rss\/1\.0\/modules\/content\/"/,
    );
    expect(xml).toContain(`<title>${escapeHtml(siteConfig.title)}</title>`);
    expect(xml).toContain(
      `<description>${escapeHtml(siteConfig.description)}</description>`,
    );
    expect(xml).toContain(`<link>${baseOrigin}</link>`);
    expect(xml).toContain(`<language>${siteConfig.lang}</language>`);

    const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(
      (match) => match[1] ?? "",
    );
    expect(items).toHaveLength(postsByDateDesc.length);

    const itemDates = items.map((item) => {
      const pubDateMatch = item.match(/<pubDate>([^<]+)<\/pubDate>/);
      expect(pubDateMatch).not.toBeNull();
      return Date.parse(pubDateMatch?.[1] ?? "");
    });
    for (let i = 1; i < itemDates.length; i += 1) {
      expect(itemDates[i - 1]).toBeGreaterThanOrEqual(itemDates[i] ?? 0);
    }

    for (const [index, post] of postsByDateDesc.entries()) {
      const item = items[index] ?? "";
      expect(item).toContain(`<link>${baseOrigin}${post.url}</link>`);

      const titleMatch = item.match(/<title>([\s\S]*?)<\/title>/);
      expect(decodeXmlEntities(titleMatch?.[1] ?? "")).toBe(post.data.title);

      const descMatch = item.match(/<description>([\s\S]*?)<\/description>/);
      expect(decodeXmlEntities(descMatch?.[1] ?? "")).toBe(
        post.data.description,
      );

      expect(item).not.toContain("&lt;script");

      const contentMatch = item.match(
        /<content:encoded>([\s\S]*?)<\/content:encoded>/,
      );
      expect(contentMatch).not.toBeNull();
      const decodedHtml = decodeXmlEntities(contentMatch?.[1] ?? "");
      expect(decodedHtml.trim().length).toBeGreaterThan(0);

      // RSS strips interactive code-copy UI chrome while keeping clean <pre><code> blocks
      expect(decodedHtml).not.toContain("code-block-header");
      expect(decodedHtml).not.toContain("code-block-lang");
      expect(decodedHtml).not.toContain("code-copy-button");
      if (post.hasFencedCode) {
        expect(decodedHtml).toMatch(/<pre\b[^>]*>\s*<code\b[^>]*>/);
      }
    }
  });
});

describe("static build output: Giscus comments", () => {
  const siteConfig = loadSiteConfig();
  const publishedPosts = loadPublishedPosts();

  it("respects site.config.yml giscus.enabled on published post detail pages", () => {
    const firstPost = publishedPosts[0];
    expect(firstPost).toBeDefined();
    if (!firstPost) return;

    const html = readDistFile(firstPost.distHtmlPath);
    if (!siteConfig.giscus.enabled) {
      expect(html).not.toContain("giscus.app");
      expect(html).not.toContain("data-giscus-section");
      expect(html).not.toContain("data-giscus-container");
      expect(html).not.toContain("giscus-frame");
    } else if (firstPost.data.comments) {
      expect(html).toContain("data-giscus-container");
    }
  });
});
