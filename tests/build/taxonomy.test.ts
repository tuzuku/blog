import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { loadSiteConfig } from "../../src/lib/site-config";

const distDir = path.resolve(process.cwd(), "dist");

function resolveDistHtmlPathFromUrl(urlPath: string): string {
  const decoded = decodeURIComponent(urlPath).replace(/^\/+|\/+$/g, "");
  return decoded
    ? path.join(distDir, decoded, "index.html")
    : path.join(distDir, "index.html");
}

function readDistHtmlByUrl(urlPath: string): string {
  const fullPath = resolveDistHtmlPathFromUrl(urlPath);
  expect(
    existsSync(fullPath),
    `Expected built file for route "${urlPath}" at ${path.relative(process.cwd(), fullPath)} (run "pnpm build" first)`,
  ).toBe(true);
  return readFileSync(fullPath, "utf-8");
}

function extractMain(html: string): string {
  const match = html.match(/<main[^>]*>([\s\S]*?)<\/main>/i);
  expect(match).not.toBeNull();
  return match?.[1] ?? "";
}

const DEMO_POST_SLUG = "editorial-paper-writing";
const DEMO_POST_TITLE = "用温暖纸张风搭建纯静态中文技术博客";
const DRAFT_POST_SLUG = "draft-writing-template";
const DRAFT_POST_TITLE = "草稿写作模板";

describe("static build output: categories (/categories & /categories/<category>)", () => {
  const siteConfig = loadSiteConfig();

  it("builds /categories listing all YAML preset categories with accurate published counts and links, excluding drafts", () => {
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

      // Overview count must exactly match the published articles rendered on /categories/<category>
      const categoryHtml = readDistHtmlByUrl(encodedHref);
      const categoryMain = extractMain(categoryHtml);
      const renderedArticles = (categoryMain.match(/<article\b/g) ?? []).length;
      expect(overviewCount).toBe(renderedArticles);

      if (category === "技术") {
        expect(overviewCount).toBeGreaterThanOrEqual(1);
      }
      if (overviewCount === 0) {
        expect(categoryMain).toMatch(/暂无/);
      }
    }

    expect(totalFromCategories).toBeGreaterThanOrEqual(1);
    expect(mainHtml).toContain('href="/tags"');
    expect(mainHtml).toContain('href="/archive"');

    // Draft post must never leak onto /categories
    expect(html).not.toContain(DRAFT_POST_SLUG);
    expect(html).not.toContain(DRAFT_POST_TITLE);
  });

  it("builds /categories/<category> for every preset category including Chinese routes and excludes drafts", () => {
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

      // Zero draft leakage on every category page (including "随笔" where draft template lives)
      expect(html).not.toContain(DRAFT_POST_SLUG);
      expect(html).not.toContain(DRAFT_POST_TITLE);
    }

    // "技术" lists the published demo post with metadata
    const techHtml = readDistHtmlByUrl(
      `/categories/${encodeURIComponent("技术")}`,
    );
    expect(techHtml).toContain(`href="/posts/${DEMO_POST_SLUG}"`);
    expect(techHtml).toContain(DEMO_POST_TITLE);
    expect(techHtml).toContain("2026-03-15");
  });
});

describe("static build output: tags (/tags & /tags/<tag>)", () => {
  const siteConfig = loadSiteConfig();
  const PUBLISHED_DEMO_TAGS = ["Astro", "排版", "静态博客"] as const;
  const DRAFT_ONLY_TAGS = ["草稿", "模板"] as const;

  it("builds /tags listing all published post tags with accurate counts and links while excluding draft-only tags", () => {
    const html = readDistHtmlByUrl("/tags");
    const mainHtml = extractMain(html);

    expect(html).toContain(`<title>标签 · ${siteConfig.title}</title>`);
    expect(html).toMatch(/<h1[\s>][\s\S]*?标签[\s\S]*?<\/h1>/);

    for (const tag of PUBLISHED_DEMO_TAGS) {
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

      // Count on /tags must match rendered articles on /tags/<tag>
      const tagPageHtml = readDistHtmlByUrl(encodedHref);
      const renderedArticles = (
        extractMain(tagPageHtml).match(/<article\b/g) ?? []
      ).length;
      expect(overviewCount).toBe(renderedArticles);
    }

    // Quick links to sibling aggregation views
    expect(mainHtml).toContain('href="/categories"');
    expect(mainHtml).toContain('href="/archive"');

    // Draft-only tags and draft posts must never appear on /tags
    for (const draftTag of DRAFT_ONLY_TAGS) {
      expect(html).not.toContain(
        `href="/tags/${encodeURIComponent(draftTag)}"`,
      );
      expect(html).not.toContain(`#${draftTag}`);
    }
    expect(html).not.toContain(DRAFT_POST_SLUG);
    expect(html).not.toContain(DRAFT_POST_TITLE);
  });

  it("builds /tags/<tag> for each published tag (English & Chinese) and never generates routes for draft-only tags", () => {
    for (const tag of PUBLISHED_DEMO_TAGS) {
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

      expect(html).toContain(`href="/posts/${DEMO_POST_SLUG}"`);
      expect(html).toContain(DEMO_POST_TITLE);
      expect(html).toContain(
        `href="/categories/${encodeURIComponent("技术")}"`,
      );

      expect(html).not.toContain(DRAFT_POST_SLUG);
      expect(html).not.toContain(DRAFT_POST_TITLE);
    }

    for (const draftTag of DRAFT_ONLY_TAGS) {
      const draftTagPath = resolveDistHtmlPathFromUrl(
        `/tags/${encodeURIComponent(draftTag)}`,
      );
      expect(
        existsSync(draftTagPath),
        `Expected draft-only tag route /tags/${draftTag} not to be built`,
      ).toBe(false);
    }
  });
});

describe("static build output: yearly archive (/archive) & taxonomy cross-links", () => {
  const siteConfig = loadSiteConfig();

  it("builds /archive grouped reverse-chronologically by year with dates, post links, category links, quick taxonomy links, and no draft leakage", () => {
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

    // Quick links to /categories and /tags
    expect(mainHtml).toContain('href="/categories"');
    expect(mainHtml).toContain('href="/tags"');

    // Yearly sections are sorted strictly descending and each section's count matches its list items
    const yearSections = Array.from(
      mainHtml.matchAll(
        /<section[^>]*aria-labelledby="archive-year-(\d{4})"[^>]*>([\s\S]*?)<\/section>/g,
      ),
    );
    expect(yearSections.length).toBeGreaterThanOrEqual(1);

    const years = yearSections.map((m) => Number(m[1]));
    expect(years).toContain(2026);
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
    expect(archivedPostTotal).toBeGreaterThanOrEqual(1);

    // Published demo post entry shows date, title linking to /posts/<slug>, and category link
    expect(mainHtml).toContain("2026-03-15");
    expect(mainHtml).toContain(`href="/posts/${DEMO_POST_SLUG}"`);
    expect(mainHtml).toContain(DEMO_POST_TITLE);
    expect(mainHtml).toContain(
      `href="/categories/${encodeURIComponent("技术")}"`,
    );

    // Draft post strictly excluded
    expect(html).not.toContain(DRAFT_POST_SLUG);
    expect(html).not.toContain(DRAFT_POST_TITLE);
  });

  it("connects every category, tag, and archive link on /, /posts, /posts/<slug>, /categories, /tags, and /archive to real built routes in dist/", () => {
    const pagesToCheck = [
      "/",
      "/posts",
      `/posts/${DEMO_POST_SLUG}`,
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

    expect(verifiedLinks).toBeGreaterThanOrEqual(12);
  });
});
