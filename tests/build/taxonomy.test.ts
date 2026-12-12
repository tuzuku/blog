import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { loadSiteConfig } from "../../src/lib/site-config";
import {
  extractMain,
  readDistHtmlByUrl,
  resolveDistHtmlPathFromUrl,
} from "./helpers";

const STRESS_POST_SLUG = "tools-for-managing-stress";
const STRESS_POST_TITLE = "管理压力和焦虑的工具 | Huberman Lab Essentials";
const FOMO_POST_SLUG = "my-fomo";
const SPRING_POST_SLUG = "spring-common-annotations";
const SPRING_POST_TITLE = "Spring 常用注解总结";

describe("static build output: categories (/categories & /categories/<category>)", () => {
  const siteConfig = loadSiteConfig();

  it("builds /categories listing all YAML preset categories with accurate published counts and links", () => {
    const html = readDistHtmlByUrl("/categories");
    const mainHtml = extractMain(html);

    expect(html).toContain(`<title>分类 · ${siteConfig.title}</title>`);
    expect(html).toMatch(/<h1[\s>][\s\S]*?分类[\s\S]*?<\/h1>/);
    expect(html).not.toMatch(/react-dom|preact|svelte|vue/i);

    let totalFromCategories = 0;
    for (const category of siteConfig.categories) {
      const encodedHref = `/categories/${encodeURIComponent(category)}`;
      const linkMatch = mainHtml.match(
        new RegExp(`<a[^>]*href="${encodedHref}"[^>]*>([\\s\\S]*?)</a>`),
      );
      expect(
        linkMatch,
        `Expected /categories to link to ${encodedHref}`,
      ).not.toBeNull();
      expect(linkMatch?.[1]).toContain(category);

      const countMatch = linkMatch?.[1]?.match(/(\d+)\s*篇/);
      expect(
        countMatch,
        `Expected published post count for category "${category}"`,
      ).not.toBeNull();
      const overviewCount = Number(countMatch?.[1]);
      totalFromCategories += overviewCount;

      const categoryHtml = readDistHtmlByUrl(encodedHref);
      const categoryMain = extractMain(categoryHtml);
      const renderedArticles = (categoryMain.match(/<article\b/g) ?? []).length;
      expect(overviewCount).toBe(renderedArticles);

      if (category === "技术" || category === "生活" || category === "随笔") {
        expect(overviewCount).toBeGreaterThanOrEqual(1);
      }
      if (overviewCount === 0) {
        expect(categoryMain).toMatch(/暂无/);
      }
    }

    expect(totalFromCategories).toBeGreaterThanOrEqual(3);
    expect(mainHtml).toContain('href="/tags"');
    expect(mainHtml).toContain('href="/archive"');
  });

  it("builds /categories/<category> for every preset category including Chinese routes", () => {
    for (const category of siteConfig.categories) {
      const encodedUrl = `/categories/${encodeURIComponent(category)}`;
      const html = readDistHtmlByUrl(encodedUrl);

      expect(html).toContain(
        `<title>分类：${category} · ${siteConfig.title}</title>`,
      );
      expect(html).toContain('href="/categories"');

      const canonicalMatch = html.match(
        /<link rel="canonical" href="([^"]+)">/,
      );
      expect(canonicalMatch).not.toBeNull();
      expect(canonicalMatch?.[1]?.replace(/\/$/, "")).toBe(
        new URL(encodedUrl, siteConfig.siteUrl).href.replace(/\/$/, ""),
      );
    }

    const techHtml = readDistHtmlByUrl(
      `/categories/${encodeURIComponent("技术")}`,
    );
    expect(techHtml).toContain(`href="/posts/${SPRING_POST_SLUG}"`);
    expect(techHtml).toContain(SPRING_POST_TITLE);
    expect(techHtml).toContain("2022-04-05");
  });
});

describe("static build output: tags (/tags & /tags/<tag>)", () => {
  const siteConfig = loadSiteConfig();
  const PUBLISHED_TAGS = [
    { tag: "Spring", slug: SPRING_POST_SLUG, title: SPRING_POST_TITLE },
    { tag: "注解", slug: SPRING_POST_SLUG, title: SPRING_POST_TITLE },
    { tag: "压力", slug: STRESS_POST_SLUG, title: STRESS_POST_TITLE },
    {
      tag: "Andrew Huberman",
      slug: STRESS_POST_SLUG,
      title: STRESS_POST_TITLE,
    },
  ] as const;

  it("builds /tags listing all published post tags with accurate counts and links", () => {
    const html = readDistHtmlByUrl("/tags");
    const mainHtml = extractMain(html);

    expect(html).toContain(`<title>标签 · ${siteConfig.title}</title>`);
    expect(html).toMatch(/<h1[\s>][\s\S]*?标签[\s\S]*?<\/h1>/);

    for (const { tag } of PUBLISHED_TAGS) {
      const encodedHref = `/tags/${encodeURIComponent(tag)}`;
      const tagLinkMatch = mainHtml.match(
        new RegExp(`<a[^>]*href="${encodedHref}"[^>]*>([\\s\\S]*?)</a>`),
      );
      expect(
        tagLinkMatch,
        `Expected /tags to link to ${encodedHref}`,
      ).not.toBeNull();
      expect(tagLinkMatch?.[1]).toContain(tag);

      const countMatches = tagLinkMatch?.[1]?.match(/>(\d+)</);
      expect(countMatches).not.toBeNull();
      const overviewCount = Number(countMatches?.[1]);
      expect(overviewCount).toBeGreaterThanOrEqual(1);

      const tagPageHtml = readDistHtmlByUrl(encodedHref);
      const renderedArticles = (
        extractMain(tagPageHtml).match(/<article\b/g) ?? []
      ).length;
      expect(overviewCount).toBe(renderedArticles);
    }

    expect(mainHtml).toContain('href="/categories"');
    expect(mainHtml).toContain('href="/archive"');
  });

  it("builds /tags/<tag> for each published tag (English & Chinese)", () => {
    for (const { tag, slug, title } of PUBLISHED_TAGS) {
      const encodedUrl = `/tags/${encodeURIComponent(tag)}`;
      const html = readDistHtmlByUrl(encodedUrl);

      expect(html).toContain(
        `<title>标签：${tag} · ${siteConfig.title}</title>`,
      );
      expect(html).toContain('href="/tags"');

      const canonicalMatch = html.match(
        /<link rel="canonical" href="([^"]+)">/,
      );
      expect(canonicalMatch).not.toBeNull();
      expect(canonicalMatch?.[1]?.replace(/\/$/, "")).toBe(
        new URL(encodedUrl, siteConfig.siteUrl).href.replace(/\/$/, ""),
      );

      expect(html).toContain(`href="/posts/${slug}"`);
      expect(html).toContain(title);
    }
  });
});

describe("static build output: yearly archive (/archive) & taxonomy cross-links", () => {
  const siteConfig = loadSiteConfig();

  it("builds /archive grouped reverse-chronologically by year (2026 then 2022) with dates, post links, and category links", () => {
    const html = readDistHtmlByUrl("/archive");
    const mainHtml = extractMain(html);

    expect(html).toContain(`<title>归档 · ${siteConfig.title}</title>`);
    expect(html).toMatch(/<a[^>]*href="\/archive"[^>]*aria-current="page"/);
    expect(html).toMatch(/<h1[\s>][\s\S]*?归档[\s\S]*?<\/h1>/);

    const canonicalMatch = html.match(/<link rel="canonical" href="([^"]+)">/);
    expect(canonicalMatch).not.toBeNull();
    expect(canonicalMatch?.[1]?.replace(/\/$/, "")).toBe(
      new URL("/archive", siteConfig.siteUrl).href.replace(/\/$/, ""),
    );

    expect(mainHtml).toContain('href="/categories"');
    expect(mainHtml).toContain('href="/tags"');

    const yearSections = Array.from(
      mainHtml.matchAll(
        /<section[^>]*aria-labelledby="archive-year-(\d{4})"[^>]*>([\s\S]*?)<\/section>/g,
      ),
    );
    expect(yearSections.length).toBeGreaterThanOrEqual(2);

    const years = yearSections.map((m) => Number(m[1]));
    expect(years).toContain(2026);
    expect(years).toContain(2022);
    for (let i = 1; i < years.length; i += 1) {
      expect(years[i - 1]).toBeGreaterThan(years[i] ?? 0);
    }

    let archivedPostTotal = 0;
    for (const match of yearSections) {
      const sectionHtml = match[2] ?? "";
      const countMatch = sectionHtml.match(/(\d+)\s*篇/);
      const itemCount = (sectionHtml.match(/<li\b/g) ?? []).length;
      expect(Number(countMatch?.[1])).toBe(itemCount);
      archivedPostTotal += itemCount;
    }

    const headerTotalMatch = mainHtml.match(/共\s*(\d+)\s*篇文章/);
    expect(Number(headerTotalMatch?.[1])).toBe(archivedPostTotal);
    expect(archivedPostTotal).toBeGreaterThanOrEqual(3);

    expect(mainHtml).toContain("2026-08-03");
    expect(mainHtml).toContain("2026-07-30");
    expect(mainHtml).toContain("2022-04-05");
    const stressIdx = mainHtml.indexOf(`href="/posts/${STRESS_POST_SLUG}"`);
    const fomoIdx = mainHtml.indexOf(`href="/posts/${FOMO_POST_SLUG}"`);
    const springIdx = mainHtml.indexOf(`href="/posts/${SPRING_POST_SLUG}"`);
    expect(stressIdx).toBeGreaterThan(-1);
    expect(fomoIdx).toBeGreaterThan(stressIdx);
    expect(springIdx).toBeGreaterThan(fomoIdx);
  });

  it("connects every category, tag, and archive link on /, /posts/<slug>, /categories, /tags, and /archive to real built routes in dist/", () => {
    const pagesToCheck = [
      "/",
      `/posts/${STRESS_POST_SLUG}`,
      `/posts/${SPRING_POST_SLUG}`,
      "/categories",
      "/tags",
      "/archive",
    ];

    let verifiedLinks = 0;
    for (const pageUrl of pagesToCheck) {
      const html = readDistHtmlByUrl(pageUrl);
      const taxonomyHrefs = Array.from(
        html.matchAll(
          /href="(\/(?:categories(?:\/[^"#?]+)?|tags(?:\/[^"#?]+)?|archive))"/g,
        ),
      ).map((m) => m[1] ?? "");

      expect(
        taxonomyHrefs.length,
        `Expected taxonomy/archive links on ${pageUrl}`,
      ).toBeGreaterThan(0);

      for (const href of new Set(taxonomyHrefs)) {
        const targetFile = resolveDistHtmlPathFromUrl(href);
        expect(
          existsSync(targetFile),
          `Broken link "${href}" found on ${pageUrl} -> expected ${path.relative(process.cwd(), targetFile)}`,
        ).toBe(true);
        verifiedLinks += 1;
      }
    }

    expect(verifiedLinks).toBeGreaterThanOrEqual(10);
  });
});
