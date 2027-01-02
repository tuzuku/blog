import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  getAdjacentPosts,
  getCategoryUrl,
  getPostExcerpt,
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
  const draftPosts = allPosts.filter(
    (post) =>
      post.data.status !== "published" || post.data.publishedAt > new Date(),
  );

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
      expect(html.match(/<h1\b/g)).toHaveLength(1);
      expect(html.includes("分钟阅读")).toBe(Boolean(post.data.readingMinutes));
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
            new RegExp(
              `<h2[^>]*\\bid="${escapeRegex(decodeURIComponent(anchor))}"`,
            ),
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

describe("homepage", () => {
  it("features only the latest post and lists every other published post once", () => {
    const html = readDistHtml("index.html");
    const [latest, ...previous] = loadPublishedPosts();
    expect(html.match(/<h1\b/g)).toHaveLength(1);
    if (!latest) {
      expect(html).toContain("还没有文章");
      return;
    }
    expect(html).toContain(escapeHtml(latest.data.title));
    expect(html).toContain(latest.formattedPubDate);
    expect(html).toContain(escapeHtml(getPostExcerpt(latest)));
    expect(html).toContain("读下去 →");
    const links = [...html.matchAll(/href="(\/posts\/[^"]+)"/g)].map(
      (m) => m[1],
    );
    expect(links).toEqual([
      latest.url,
      latest.url,
      ...previous.map((p) => p.url),
    ]);
    for (const post of previous) {
      expect(html).toContain(escapeHtml(post.data.title));
      expect(html).toContain(post.formattedPubDate.slice(5));
    }
  });
});
