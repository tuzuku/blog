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

const DEMO_POST_SLUG = "editorial-paper-writing";
const DEMO_POST_TITLE = "用温暖纸张风搭建纯静态中文技术博客";
const DEMO_POST_DESC =
  "从排版行宽、亮暗双色系统、内容目录结构到本地图片管线，记录这座纯静态博客的基础写作与阅读设计。";
const SECOND_DEMO_POST_SLUG = "technical-writing-showcase";
const SECOND_DEMO_POST_TITLE =
  "技术写作排版全特性展示：代码、提示框、数学公式与图表";
const SECOND_DEMO_POST_DESC =
  "集中演示 Shiki 双主题代码高亮与复制、五类语义化 Callout 提示框、构建期 KaTeX 数学公式、按需双色 Mermaid 图表以及原生图片灯箱体验。";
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

  it("prioritizes custom frontmatter cover for og:image and twitter:image on /posts/technical-writing-showcase", () => {
    const html = readDistFile(`posts/${SECOND_DEMO_POST_SLUG}/index.html`);

    const ogImage = getMetaContent(html, "property", "og:image");
    const twitterImage = getMetaContent(html, "name", "twitter:image");

    expect(ogImage).not.toBeNull();
    expect(ogImage).not.toBe(expectedDefaultOgUrl);
    expect(ogImage).toMatch(
      new RegExp(
        `^${siteConfig.siteUrl.replace(/\/$/, "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/_astro/rendering-pipeline[^"]+\\.(png|jpe?g|webp)$`,
        "i",
      ),
    );
    expect(twitterImage).toBe(ogImage);

    // Referenced cover asset actually exists in dist/
    const imagePath = new URL(ogImage ?? "").pathname.replace(/^\//, "");
    expect(
      existsSync(path.join(distDir, imagePath)),
      `Expected custom cover OG asset ${imagePath} to exist in dist/`,
    ).toBe(true);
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
    expect(sitemapXml).toContain(
      `<loc>${baseOrigin}/posts/${SECOND_DEMO_POST_SLUG}/</loc>`,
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

    // Both published demo posts are emitted in newest-first pubDate order
    const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(
      (match) => match[1] ?? "",
    );
    expect(items).toHaveLength(2);

    const [newestItem = "", olderItem = ""] = items;

    // Demo Post #2 (2026-03-22) appears first
    expect(newestItem).toContain(`<title>${SECOND_DEMO_POST_TITLE}</title>`);
    expect(newestItem).toContain(
      `<link>${baseOrigin}/posts/${SECOND_DEMO_POST_SLUG}/</link>`,
    );
    expect(newestItem).toContain(
      `<description>${SECOND_DEMO_POST_DESC}</description>`,
    );
    expect(newestItem).toContain(
      "<pubDate>Sun, 22 Mar 2026 00:00:00 GMT</pubDate>",
    );

    const newestContentMatch = newestItem.match(
      /<content:encoded>([\s\S]*?)<\/content:encoded>/,
    );
    expect(
      newestContentMatch,
      "Expected <content:encoded> with full post HTML for Demo Post #2 in /rss.xml",
    ).not.toBeNull();
    const newestEncodedContent = newestContentMatch?.[1] ?? "";
    const newestDecodedHtml = decodeXmlEntities(newestEncodedContent);
    expect(newestEncodedContent).toContain("代码高亮与一键复制");
    expect(newestEncodedContent).toContain("同仓配图与原生图片灯箱");
    expect(newestEncodedContent).toContain(
      `${baseOrigin}/_astro/rendering-pipeline`,
    );
    expect(newestEncodedContent).not.toContain('src="/_astro/');
    expect(newestEncodedContent).not.toContain("src=&quot;/_astro/");
    expect(newestEncodedContent).not.toContain("&lt;script");

    // RSS strips interactive code-copy UI chrome while keeping clean <pre><code> blocks
    expect(newestDecodedHtml).not.toContain("code-block-header");
    expect(newestDecodedHtml).not.toContain("code-block-lang");
    expect(newestDecodedHtml).not.toContain("code-copy-button");
    expect(newestDecodedHtml).not.toMatch(/>\s*复制\s*</);
    expect(newestDecodedHtml).toMatch(/<pre\b[^>]*>\s*<code\b[^>]*>/);
    expect(newestDecodedHtml).toContain("MarkdownPipelineConfig");
    expect(newestDecodedHtml).toContain(
      "<pre><code>pnpm lint &amp;&amp; pnpm check &amp;&amp; pnpm build</code></pre>",
    );

    // RSS replaces KaTeX MathML+HTML duplicates with clean TeX source
    expect(newestDecodedHtml).not.toContain("katex-mathml");
    expect(newestDecodedHtml).not.toContain("katex-html");
    expect(newestDecodedHtml).not.toContain('class="katex"');
    expect(newestDecodedHtml).not.toContain('class="katex-display"');
    expect(newestDecodedHtml).not.toContain("O(nlog⁡n)O(n \\log n)");
    expect(newestDecodedHtml).toContain("<code>O(n \\log n)</code>");
    expect(newestDecodedHtml).toContain("<code>e^{i\\pi} + 1 = 0</code>");
    expect(newestDecodedHtml).toMatch(
      /<pre class="math-block">[\s\S]*?\\mathcal\{L\}\(\\theta\)[\s\S]*?<\/pre>/,
    );

    // Demo Post #1 (2026-03-15) appears second
    expect(olderItem).toContain(`<title>${DEMO_POST_TITLE}</title>`);
    expect(olderItem).toContain(
      `<link>${baseOrigin}/posts/${DEMO_POST_SLUG}/</link>`,
    );
    expect(olderItem).toContain(`<description>${DEMO_POST_DESC}</description>`);
    expect(olderItem).toContain(
      "<pubDate>Sun, 15 Mar 2026 00:00:00 GMT</pubDate>",
    );

    // Full post content inside <content:encoded> with absolute image URL
    const olderContentMatch = olderItem.match(
      /<content:encoded>([\s\S]*?)<\/content:encoded>/,
    );
    expect(
      olderContentMatch,
      "Expected <content:encoded> with full post HTML for Demo Post #1 in /rss.xml",
    ).not.toBeNull();
    const olderEncodedContent = olderContentMatch?.[1] ?? "";
    expect(olderEncodedContent).toContain("为什么选择温暖纸张风");
    expect(olderEncodedContent).toContain("本地图片同仓托管");
    expect(olderEncodedContent).toContain(
      `${baseOrigin}/_astro/editorial-layout`,
    );
    expect(olderEncodedContent).not.toContain('src="/_astro/');
    expect(olderEncodedContent).not.toContain("src=&quot;/_astro/");
    expect(olderEncodedContent).not.toContain("&lt;script");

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
