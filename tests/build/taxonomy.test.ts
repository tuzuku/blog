import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { loadSiteConfig } from "../../src/lib/site-config";
import {
  buildCategorySummaries,
  buildTagSummaries,
  buildYearlyArchive,
} from "../../src/lib/taxonomy";
import {
  escapeHtml,
  escapeRegex,
  loadPublishedPosts,
  loadPublishedPostsByDateDesc,
} from "../helpers/published-posts";
import {
  extractMain,
  readDistHtmlByUrl,
  resolveDistHtmlPathFromUrl,
} from "./helpers";

describe("static build output: categories (/categories & /categories/<category>)", () => {
  const siteConfig = loadSiteConfig();
  const publishedPosts = loadPublishedPosts();
  const categorySummaries = buildCategorySummaries(
    publishedPosts,
    siteConfig.categories,
  );

  it("builds /categories listing all YAML preset categories with accurate published counts and links", () => {
    const html = readDistHtmlByUrl("/categories");
    const mainHtml = extractMain(html);

    expect(html).toContain(`<title>分类 · ${siteConfig.title}</title>`);
    expect(html).toMatch(/<h1[\s>][\s\S]*?分类[\s\S]*?<\/h1>/);
    expect(html).not.toMatch(/react-dom|preact|svelte|vue/i);

    let totalFromCategories = 0;
    for (const summary of categorySummaries) {
      const linkMatch = mainHtml.match(
        new RegExp(
          `<a[^>]*href="${escapeRegex(summary.url)}"[^>]*>([\\s\\S]*?)</a>`,
        ),
      );
      expect(
        linkMatch,
        `Expected /categories to link to ${summary.url}`,
      ).not.toBeNull();
      expect(linkMatch?.[1]).toContain(summary.name);

      const countMatch = linkMatch?.[1]?.match(/(\d+)\s*篇/);
      expect(
        countMatch,
        `Expected published post count for category "${summary.name}"`,
      ).not.toBeNull();
      const overviewCount = Number(countMatch?.[1]);
      expect(overviewCount).toBe(summary.count);
      totalFromCategories += overviewCount;

      const categoryHtml = readDistHtmlByUrl(summary.url);
      const categoryMain = extractMain(categoryHtml);
      const renderedArticles = (categoryMain.match(/<article\b/g) ?? []).length;
      expect(overviewCount).toBe(renderedArticles);

      if (overviewCount === 0) {
        expect(categoryMain).toMatch(/暂无/);
      }
    }

    expect(totalFromCategories).toBe(publishedPosts.length);
    expect(mainHtml).toContain('href="/tags"');
    expect(mainHtml).toContain('href="/archive"');
  });

  it("builds /categories/<category> for every preset category with matching canonical URLs and posts", () => {
    for (const summary of categorySummaries) {
      const html = readDistHtmlByUrl(summary.url);

      expect(html).toContain(
        `<title>分类：${summary.name} · ${siteConfig.title}</title>`,
      );
      expect(html).toContain('href="/categories"');

      const canonicalMatch = html.match(
        /<link rel="canonical" href="([^"]+)">/,
      );
      expect(canonicalMatch).not.toBeNull();
      expect(canonicalMatch?.[1]?.replace(/\/$/, "")).toBe(
        new URL(summary.url, siteConfig.siteUrl).href.replace(/\/$/, ""),
      );

      for (const post of summary.posts) {
        expect(html).toContain(`href="${post.url}"`);
        expect(html).toContain(escapeHtml(post.data.title));
        expect(html).toContain(post.formattedPubDate);
      }
    }
  });
});

describe("static build output: tags (/tags & /tags/<tag>)", () => {
  const siteConfig = loadSiteConfig();
  const publishedPosts = loadPublishedPosts();
  const tagSummaries = buildTagSummaries(publishedPosts);

  it("builds /tags listing all published post tags with accurate counts and links", () => {
    const html = readDistHtmlByUrl("/tags");
    const mainHtml = extractMain(html);

    expect(html).toContain(`<title>标签 · ${siteConfig.title}</title>`);
    expect(html).toMatch(/<h1[\s>][\s\S]*?标签[\s\S]*?<\/h1>/);

    for (const summary of tagSummaries) {
      const tagLinkMatch = mainHtml.match(
        new RegExp(
          `<a[^>]*href="${escapeRegex(summary.url)}"[^>]*>([\\s\\S]*?)</a>`,
        ),
      );
      expect(
        tagLinkMatch,
        `Expected /tags to link to ${summary.url}`,
      ).not.toBeNull();
      expect(tagLinkMatch?.[1]).toContain(escapeHtml(summary.name));

      const countMatches = tagLinkMatch?.[1]?.match(/>(\d+)</);
      expect(countMatches).not.toBeNull();
      const overviewCount = Number(countMatches?.[1]);
      expect(overviewCount).toBe(summary.count);

      const tagPageHtml = readDistHtmlByUrl(summary.url);
      const renderedArticles = (
        extractMain(tagPageHtml).match(/<article\b/g) ?? []
      ).length;
      expect(overviewCount).toBe(renderedArticles);
    }

    expect(mainHtml).toContain('href="/categories"');
    expect(mainHtml).toContain('href="/archive"');
  });

  it("builds /tags/<tag> for every published tag with matching canonical URLs and posts", () => {
    for (const summary of tagSummaries) {
      const html = readDistHtmlByUrl(summary.url);

      expect(html).toContain(
        `<title>标签：${escapeHtml(summary.name)} · ${siteConfig.title}</title>`,
      );
      expect(html).toContain('href="/tags"');

      const canonicalMatch = html.match(
        /<link rel="canonical" href="([^"]+)">/,
      );
      expect(canonicalMatch).not.toBeNull();
      expect(canonicalMatch?.[1]?.replace(/\/$/, "")).toBe(
        new URL(summary.url, siteConfig.siteUrl).href.replace(/\/$/, ""),
      );

      for (const post of summary.posts) {
        expect(html).toContain(`href="${post.url}"`);
        expect(html).toContain(escapeHtml(post.data.title));
      }
    }
  });
});

describe("static build output: yearly archive (/archive) & taxonomy cross-links", () => {
  const siteConfig = loadSiteConfig();
  const publishedPosts = loadPublishedPostsByDateDesc();
  const yearlyArchive = buildYearlyArchive(publishedPosts);

  it("builds /archive grouped reverse-chronologically by year with accurate counts, dates, and post order", () => {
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
    expect(yearSections).toHaveLength(yearlyArchive.length);

    const renderedYears = yearSections.map((m) => Number(m[1]));
    expect(renderedYears).toEqual(yearlyArchive.map((g) => g.year));

    let archivedPostTotal = 0;
    for (const [idx, match] of yearSections.entries()) {
      const sectionHtml = match[2] ?? "";
      const expectedGroup = yearlyArchive[idx];
      const countMatch = sectionHtml.match(/(\d+)\s*篇/);
      const itemCount = (sectionHtml.match(/<li\b/g) ?? []).length;
      expect(Number(countMatch?.[1])).toBe(expectedGroup?.count);
      expect(itemCount).toBe(expectedGroup?.count);
      archivedPostTotal += itemCount;

      let lastPostIdx = -1;
      for (const post of expectedGroup?.posts ?? []) {
        const pos = sectionHtml.indexOf(`href="${post.url}"`);
        expect(pos).toBeGreaterThan(lastPostIdx);
        lastPostIdx = pos;
        expect(sectionHtml).toContain(post.formattedPubDate);
      }
    }

    const headerTotalMatch = mainHtml.match(/共\s*(\d+)\s*篇文章/);
    expect(Number(headerTotalMatch?.[1])).toBe(archivedPostTotal);
    expect(archivedPostTotal).toBe(publishedPosts.length);
  });

  it("connects every category, tag, and archive link on core pages to real built routes in dist/", () => {
    const pagesToCheck = [
      "/",
      ...publishedPosts.slice(0, 3).map((post) => post.url),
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

    expect(verifiedLinks).toBeGreaterThanOrEqual(5);
  });
});
