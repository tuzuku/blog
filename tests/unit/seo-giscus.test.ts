import { describe, expect, it } from "vitest";
import {
  buildGiscusContainerAttributes,
  createGiscusThemeMessage,
  isGiscusActive,
  resolveGiscusConfig,
} from "../../src/lib/giscus";
import {
  buildArticleJsonLd,
  buildWebsiteJsonLd,
  resolveOgImageUrl,
  resolveSeoMeta,
  toOgLocale,
} from "../../src/lib/seo";
import { loadSiteConfig } from "../../src/lib/site-config";

describe("SEO & JSON-LD helpers", () => {
  const siteConfig = loadSiteConfig();

  it("normalizes canonical URLs without trailing slashes for non-root paths and resolves OG locales/images", () => {
    expect(toOgLocale("zh-CN")).toBe("zh_CN");
    expect(toOgLocale("en")).toBe("en");
    expect(toOgLocale("")).toBe("zh_CN");

    expect(
      resolveOgImageUrl({
        defaultOgImage: "/og-default.png",
        siteUrl: "https://tuzuku.me",
      }),
    ).toBe("https://tuzuku.me/og-default.png");

    const seo = resolveSeoMeta({
      siteConfig,
      pathname: "/posts/demo/",
      title: "示例文章",
      description: "摘要",
      ogType: "article",
      publishedTime: new Date("2026-04-01T00:00:00.000Z"),
      tags: ["Astro"],
    });

    expect(seo.canonicalUrl).toBe(
      new URL("/posts/demo", siteConfig.siteUrl).href,
    );
    expect(seo.title).toBe(`示例文章 · ${siteConfig.title}`);
    expect(seo.article?.tags).toEqual(["Astro"]);

    const articleLd = buildArticleJsonLd({
      siteConfig,
      seo,
      category: "技术",
    });
    expect(articleLd["@type"]).toBe("BlogPosting");
    expect(articleLd.articleSection).toBe("技术");
    expect(articleLd.keywords).toBe("Astro");

    const websiteLd = buildWebsiteJsonLd({ siteConfig });
    expect(websiteLd["@type"]).toBe("WebSite");
    expect(websiteLd.name).toBe(siteConfig.title);
  });
});

describe("Giscus helpers", () => {
  const baseGiscus = {
    enabled: true,
    repo: "tuzuku/blog",
    repoId: "R_123",
    category: "Announcements",
    categoryId: "DIC_456",
    mapping: "pathname",
    lang: "zh-CN",
  };

  it("disables Giscus when site flag, post flag, or required credentials are missing", () => {
    expect(isGiscusActive(baseGiscus, true)).toBe(true);
    expect(isGiscusActive(baseGiscus, false)).toBe(false);
    expect(isGiscusActive({ ...baseGiscus, enabled: false }, true)).toBe(false);
    expect(isGiscusActive({ ...baseGiscus, repoId: "  " }, true)).toBe(false);
    expect(resolveGiscusConfig({ ...baseGiscus, repo: "" })).toBeNull();
  });

  it("builds container attributes and theme sync postMessage payload", () => {
    const resolved = resolveGiscusConfig(baseGiscus);
    expect(resolved).not.toBeNull();
    if (!resolved) return;

    const attrs = buildGiscusContainerAttributes(resolved);
    expect(attrs["data-repo"]).toBe("tuzuku/blog");
    expect(attrs["data-lang"]).toBe("zh-CN");
    expect(createGiscusThemeMessage("dark")).toEqual({
      giscus: { setConfig: { theme: "dark" } },
    });
  });
});
