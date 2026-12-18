import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  getAdjacentPosts,
  getCategoryUrl,
  getTagUrl,
} from "../../src/lib/post-utils";
import { loadSiteConfig } from "../../src/lib/site-config";
import {
  escapeHtml,
  escapeRegex,
  loadAllPostsFromDisk,
  loadPublishedPosts,
  loadPublishedPostsByDateDesc,
  readBuiltPostTocAnchors,
} from "../helpers/published-posts";
import { DIST_DIR as distDir, readDistHtml } from "./helpers";

describe("static build output: post detail pages (/posts/<slug>)", () => {
  const siteConfig = loadSiteConfig();
  const allPosts = loadAllPostsFromDisk();
  const publishedPosts = loadPublishedPosts();
  const chronologicalPosts = loadPublishedPostsByDateDesc();
  const draftPosts = allPosts.filter((post) => post.data.draft);

  it("builds stable permalink /posts/<slug> for every published post with title, dates, reading stats, category, tags, and adjacent nav", () => {
    expect(publishedPosts.length).toBeGreaterThanOrEqual(1);

    for (const post of publishedPosts) {
      const html = readDistHtml(post.distHtmlPath);

      expect(html).toContain(
        `<title>${escapeHtml(post.data.title)} · ${escapeHtml(siteConfig.title)}</title>`,
      );

      const canonicalMatch = html.match(
        /<link rel="canonical" href="([^"]+)">/,
      );
      expect(canonicalMatch).not.toBeNull();
      expect(canonicalMatch?.[1]).toBe(
        new URL(post.url, siteConfig.siteUrl).href,
      );
      expect(html).toContain('type="application/ld+json"');
      expect(html).toContain('"@type":"BlogPosting"');

      expect(html).toContain(post.formattedPubDate);
      expect(html).toMatch(/共\s*\d+\s*字/);
      expect(html).toMatch(/约\s*\d+\s*分钟/);
      expect(html).toContain(`href="${getCategoryUrl(post.data.category)}"`);

      for (const tag of post.data.tags) {
        expect(html).toContain(`href="${getTagUrl(tag)}"`);
      }

      const { prev, next } = getAdjacentPosts(chronologicalPosts, post.id);
      if (prev) {
        expect(html).toMatch(
          new RegExp(
            `<a[^>]*href="${escapeRegex(prev.url)}"[^>]*rel="prev"|<a[^>]*rel="prev"[^>]*href="${escapeRegex(prev.url)}"`,
          ),
        );
      }
      if (next) {
        expect(html).toMatch(
          new RegExp(
            `<a[^>]*href="${escapeRegex(next.url)}"[^>]*rel="next"|<a[^>]*rel="next"[^>]*href="${escapeRegex(next.url)}"`,
          ),
        );
      }
    }
  });

  it("renders matching heading IDs for desktop + mobile TOC anchors and omits TOC gracefully on headingless posts", () => {
    for (const post of publishedPosts) {
      const html = readDistHtml(post.distHtmlPath);
      const tocAnchors = readBuiltPostTocAnchors(post);

      if (tocAnchors.length > 0) {
        expect(html).toMatch(/data-toc-desktop/);
        expect(html).toMatch(/<details[^>]*data-toc-mobile/);
        for (const anchor of tocAnchors) {
          expect(html).toMatch(
            new RegExp(`<h[23][^>]*\\bid="${escapeRegex(anchor)}"`),
          );
        }
      } else {
        expect(html).not.toMatch(/data-toc-desktop/);
        expect(html).not.toMatch(/data-toc-mobile/);
      }
    }
  });

  it("excludes draft posts from production dist/posts/ output", () => {
    for (const draft of draftPosts) {
      expect(existsSync(path.join(distDir, draft.distHtmlPath))).toBe(false);
    }
  });
});

describe("static build output: homepage latest posts", () => {
  const siteConfig = loadSiteConfig();
  const publishedPosts = loadPublishedPosts();
  const draftPosts = loadAllPostsFromDisk().filter((post) => post.data.draft);

  it("renders 最新文章 section on homepage in listing order matching site.config.yml pagination with zero draft leakage", () => {
    const html = readDistHtml("index.html");

    const latestSectionMatch = html.match(
      /<section[^>]*aria-labelledby="latest-posts-heading"[^>]*>([\s\S]*?)<\/section>/,
    );
    expect(
      latestSectionMatch,
      'Expected <section aria-labelledby="latest-posts-heading"> on homepage',
    ).not.toBeNull();

    const sectionHtml = latestSectionMatch?.[1] ?? "";
    expect(sectionHtml).toContain("最新文章");

    const expectedFirstPage = publishedPosts.slice(
      0,
      siteConfig.pagination.homePostsCount,
    );
    const postArticles = sectionHtml.match(/<article\b/g) ?? [];
    expect(postArticles.length).toBe(expectedFirstPage.length);

    let lastIdx = -1;
    for (const post of expectedFirstPage) {
      const linkToken = `href="${post.url}"`;
      const idx = sectionHtml.indexOf(linkToken);
      expect(idx, `Expected homepage to link to ${post.url}`).toBeGreaterThan(
        lastIdx,
      );
      lastIdx = idx;

      expect(sectionHtml).toContain(escapeHtml(post.data.title));
      expect(sectionHtml).toContain(post.formattedPubDate);
      expect(sectionHtml).toContain(
        `href="${getCategoryUrl(post.data.category)}"`,
      );
    }

    if (expectedFirstPage.length > 0) {
      expect(sectionHtml).toMatch(/约\s*\d+\s*分钟/);
    }

    for (const draft of draftPosts) {
      expect(html).not.toContain(`href="${draft.url}"`);
    }
  });
});
