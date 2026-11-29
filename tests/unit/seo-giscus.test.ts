import { describe, expect, it } from "vitest";
import {
  buildGiscusScriptAttributes,
  createGiscusThemeMessage,
  isGiscusActive,
  resolveGiscusConfig,
} from "../../src/lib/giscus";
import { sanitizeRssHtml, sortPostsForRss } from "../../src/lib/rss";
import { resolveOgImageUrl, resolveSeoMeta } from "../../src/lib/seo";
import type { SiteConfig } from "../../src/lib/site-config";

const MOCK_SITE_CONFIG: SiteConfig = {
  title: "tuzuku",
  subtitle: "温暖纸间的技术长文、随笔与碎片",
  description: "tuzuku 的简体中文个人博客，记录软件工程与随笔。",
  siteUrl: "https://tuzuku.dev",
  lang: "zh-CN",
  author: {
    name: "tuzuku",
    bio: "喜欢安静阅读与动手造轮子的写作者。",
  },
  nav: [{ label: "首页", href: "/" }],
  categories: ["技术", "随笔"],
  socials: [],
  pagination: {
    homePostsCount: 5,
    homeMemosCount: 3,
    postsPerPage: 10,
    memosPerPage: 15,
  },
  defaultOgImage: "/og-default.png",
  giscus: {
    enabled: false,
    repo: "",
    repoId: "",
    category: "",
    categoryId: "",
    mapping: "pathname",
    lang: "zh-CN",
  },
};

describe("SEO & Open Graph metadata resolution", () => {
  it("prioritizes post custom cover over defaultOgImage and resolves relative paths to absolute URLs", () => {
    expect(
      resolveOgImageUrl({
        cover: "/_astro/custom-cover.abc123.png",
        defaultOgImage: "/og-default.png",
        siteUrl: "https://tuzuku.dev",
      }),
    ).toBe("https://tuzuku.dev/_astro/custom-cover.abc123.png");

    expect(
      resolveOgImageUrl({
        cover: { src: "/_astro/image-meta.def456.jpg" },
        defaultOgImage: "/og-default.png",
        siteUrl: "https://tuzuku.dev",
      }),
    ).toBe("https://tuzuku.dev/_astro/image-meta.def456.jpg");

    expect(
      resolveOgImageUrl({
        cover: "https://cdn.tuzuku.dev/covers/custom.png",
        defaultOgImage: "/og-default.png",
        siteUrl: "https://tuzuku.dev",
      }),
    ).toBe("https://cdn.tuzuku.dev/covers/custom.png");
  });

  it("falls back to defaultOgImage resolved against siteUrl when cover is missing or blank", () => {
    expect(
      resolveOgImageUrl({
        cover: undefined,
        defaultOgImage: "/og-default.png",
        siteUrl: "https://tuzuku.dev",
      }),
    ).toBe("https://tuzuku.dev/og-default.png");

    expect(
      resolveOgImageUrl({
        cover: "   ",
        defaultOgImage: "/og-default.png",
        siteUrl: "https://tuzuku.dev",
      }),
    ).toBe("https://tuzuku.dev/og-default.png");

    expect(
      resolveOgImageUrl({
        cover: null,
        defaultOgImage: "https://tuzuku.dev/assets/og.png",
        siteUrl: "https://tuzuku.dev",
      }),
    ).toBe("https://tuzuku.dev/assets/og.png");
  });

  it("builds complete website SEO metadata for non-article pages", () => {
    const seo = resolveSeoMeta({
      siteConfig: MOCK_SITE_CONFIG,
      pathname: "/",
    });

    expect(seo).toEqual({
      title: "tuzuku",
      ogTitle: "tuzuku",
      description: "tuzuku 的简体中文个人博客，记录软件工程与随笔。",
      canonicalUrl: "https://tuzuku.dev/",
      ogType: "website",
      ogSiteName: "tuzuku",
      ogLocale: "zh_CN",
      ogImage: "https://tuzuku.dev/og-default.png",
      twitterCard: "summary_large_image",
      article: null,
    });
  });

  it("builds article SEO metadata with cover priority, ISO dates, and tags for post detail pages", () => {
    const seo = resolveSeoMeta({
      siteConfig: MOCK_SITE_CONFIG,
      pathname: "/posts/editorial-paper-writing",
      title: "用温暖纸张风搭建纯静态中文技术博客",
      description: "记录这座纯静态博客的基础写作与阅读设计。",
      ogType: "article",
      ogImage: "/_astro/cover.123.png",
      publishedTime: new Date("2026-03-15T00:00:00.000Z"),
      modifiedTime: new Date("2026-03-20T00:00:00.000Z"),
      tags: ["Astro", "排版"],
    });

    expect(seo).toEqual({
      title: "用温暖纸张风搭建纯静态中文技术博客 · tuzuku",
      ogTitle: "用温暖纸张风搭建纯静态中文技术博客",
      description: "记录这座纯静态博客的基础写作与阅读设计。",
      canonicalUrl: "https://tuzuku.dev/posts/editorial-paper-writing",
      ogType: "article",
      ogSiteName: "tuzuku",
      ogLocale: "zh_CN",
      ogImage: "https://tuzuku.dev/_astro/cover.123.png",
      twitterCard: "summary_large_image",
      article: {
        publishedTime: "2026-03-15T00:00:00.000Z",
        modifiedTime: "2026-03-20T00:00:00.000Z",
        author: "tuzuku",
        tags: ["Astro", "排版"],
      },
    });
  });
});

describe("Giscus comments activation and configuration", () => {
  const COMPLETE_GISCUS: SiteConfig["giscus"] = {
    enabled: true,
    repo: "tuzuku/blog",
    repoId: "R_kgDOExample",
    category: "Announcements",
    categoryId: "DIC_kwDOExample",
    mapping: "pathname",
    lang: "zh-CN",
  };

  it("returns inactive / null when disabled in site.config.yml", () => {
    const disabled = { ...COMPLETE_GISCUS, enabled: false };
    expect(isGiscusActive(disabled, true)).toBe(false);
    expect(resolveGiscusConfig(disabled, true)).toBeNull();
  });

  it("returns inactive / null when any required repository parameter is empty or whitespace", () => {
    const missingCases: SiteConfig["giscus"][] = [
      { ...COMPLETE_GISCUS, repo: "" },
      { ...COMPLETE_GISCUS, repo: "   " },
      { ...COMPLETE_GISCUS, repoId: "" },
      { ...COMPLETE_GISCUS, category: "" },
      { ...COMPLETE_GISCUS, categoryId: "  " },
    ];

    for (const candidate of missingCases) {
      expect(isGiscusActive(candidate, true)).toBe(false);
      expect(resolveGiscusConfig(candidate, true)).toBeNull();
    }
  });

  it("honors post-level comments: false override even when site Giscus config is enabled and complete", () => {
    expect(isGiscusActive(COMPLETE_GISCUS, false)).toBe(false);
    expect(resolveGiscusConfig(COMPLETE_GISCUS, false)).toBeNull();
  });

  it("returns trimmed mount config, script data-* attributes, and theme postMessage payload when active", () => {
    const padded = {
      ...COMPLETE_GISCUS,
      repo: "  tuzuku/blog  ",
      repoId: " R_kgDOExample ",
      category: " Announcements ",
      categoryId: " DIC_kwDOExample ",
    };

    expect(isGiscusActive(padded, true)).toBe(true);
    const resolved = resolveGiscusConfig(padded, true);
    expect(resolved).toEqual({
      repo: "tuzuku/blog",
      repoId: "R_kgDOExample",
      category: "Announcements",
      categoryId: "DIC_kwDOExample",
      mapping: "pathname",
      lang: "zh-CN",
      strict: "0",
      reactionsEnabled: "1",
      emitMetadata: "0",
      inputPosition: "top",
      loading: "lazy",
    });

    if (!resolved) {
      throw new Error("Expected resolved Giscus config");
    }

    expect(buildGiscusScriptAttributes(resolved, "dark")).toEqual({
      "data-repo": "tuzuku/blog",
      "data-repo-id": "R_kgDOExample",
      "data-category": "Announcements",
      "data-category-id": "DIC_kwDOExample",
      "data-mapping": "pathname",
      "data-strict": "0",
      "data-reactions-enabled": "1",
      "data-emit-metadata": "0",
      "data-input-position": "top",
      "data-theme": "dark",
      "data-lang": "zh-CN",
      "data-loading": "lazy",
    });

    expect(createGiscusThemeMessage("light")).toEqual({
      giscus: { setConfig: { theme: "light" } },
    });
    expect(createGiscusThemeMessage("dark")).toEqual({
      giscus: { setConfig: { theme: "dark" } },
    });
  });
});

describe("RSS HTML sanitization and post ordering", () => {
  it("preserves article HTML and images while converting root-relative asset and link URLs to absolute URLs", () => {
    const rawHtml = `
      <h2 id="intro">引言</h2>
      <p>查看 <a href="/posts/other">另一篇文章</a> 或 <a href="#intro">本页锚点</a>。</p>
      <p><img src="/_astro/editorial-layout.abc123.webp" alt="版式示意" width="960" height="540" loading="lazy" /></p>
      <script>alert("xss")</script>
      <p onclick="evil()">正文段落</p>
    `;

    const sanitized = sanitizeRssHtml(rawHtml, "https://tuzuku.dev");

    expect(sanitized).toContain('<h2 id="intro">引言</h2>');
    expect(sanitized).toContain('href="https://tuzuku.dev/posts/other"');
    expect(sanitized).toContain('href="#intro"');
    expect(sanitized).toContain(
      'src="https://tuzuku.dev/_astro/editorial-layout.abc123.webp"',
    );
    expect(sanitized).toContain('alt="版式示意"');
    expect(sanitized).not.toContain("<script");
    expect(sanitized).not.toContain("onclick");
  });

  it("orders RSS posts strictly by newest pubDate first regardless of pinned status", () => {
    const ordered = sortPostsForRss([
      {
        id: "older-pinned",
        data: { pubDate: new Date("2026-01-10"), pinned: true, draft: false },
      },
      {
        id: "newest-regular",
        data: { pubDate: new Date("2026-03-20"), pinned: false, draft: false },
      },
      {
        id: "middle-regular",
        data: { pubDate: new Date("2026-02-15"), pinned: false, draft: false },
      },
    ]);

    expect(ordered.map((post) => post.id)).toEqual([
      "newest-regular",
      "middle-regular",
      "older-pinned",
    ]);
  });
});
