import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { loadSiteConfig } from "../../src/lib/site-config";
import { DIST_DIR as distDir, readDistHtml } from "./helpers";

const STRESS_POST_SLUG = "tools-for-managing-stress";
const STRESS_POST_TITLE = "管理压力和焦虑的工具 | Huberman Lab Essentials";
const FOMO_POST_SLUG = "my-fomo";
const FOMO_POST_TITLE = "我的FOMO";
const SPRING_POST_SLUG = "spring-common-annotations";
const SPRING_POST_TITLE = "Spring 常用注解总结";

describe("static build output: post detail pages (/posts/<slug>)", () => {
  const siteConfig = loadSiteConfig();

  it("builds stable permalink /posts/<slug> with title, dates, reading stats, category, tags, and adjacent nav", () => {
    const html = readDistHtml(`posts/${STRESS_POST_SLUG}/index.html`);

    expect(html).toContain(
      `<title>${STRESS_POST_TITLE} · ${siteConfig.title}</title>`,
    );

    const canonicalMatch = html.match(/<link rel="canonical" href="([^"]+)">/);
    expect(canonicalMatch).not.toBeNull();
    expect(canonicalMatch?.[1]?.replace(/\/$/, "")).toBe(
      new URL(`/posts/${STRESS_POST_SLUG}`, siteConfig.siteUrl).href.replace(
        /\/$/,
        "",
      ),
    );

    expect(html).toContain("2026-08-03");
    expect(html).toMatch(/共\s*\d+\s*字/);
    expect(html).toMatch(/约\s*\d+\s*分钟/);
    expect(html).toContain(`href="/categories/${encodeURIComponent("生活")}"`);
    expect(html).toContain(`href="/tags/${encodeURIComponent("压力")}"`);
    expect(html).toContain(
      `href="/tags/${encodeURIComponent("Andrew Huberman")}"`,
    );
    expect(html).toMatch(
      new RegExp(
        `<a[^>]*href="/posts/${FOMO_POST_SLUG}"[^>]*rel="next"|<a[^>]*rel="next"[^>]*href="/posts/${FOMO_POST_SLUG}"`,
      ),
    );
  });

  it("renders matching heading IDs and desktop + mobile table of contents anchors", () => {
    const html = readDistHtml(`posts/${STRESS_POST_SLUG}/index.html`);

    expect(html).toMatch(/data-toc-desktop/);
    expect(html).toMatch(/<details[^>]*data-toc-mobile/);

    const desktopTocMatch = html.match(
      /<nav[^>]*data-toc-desktop[^>]*>([\s\S]*?)<\/nav>/,
    );
    expect(desktopTocMatch).not.toBeNull();
    const tocLinks = [
      ...(desktopTocMatch?.[1] ?? "").matchAll(/href="#([^"]+)"/g),
    ].map((match) => match[1]);

    expect(tocLinks.length).toBeGreaterThanOrEqual(5);

    for (const anchor of tocLinks) {
      expect(html).toMatch(new RegExp(`<h[23][^>]*\\bid="${anchor}"`));
    }
  });

  it("omits TOC gracefully on short untitled-heading posts such as /posts/my-fomo", () => {
    const html = readDistHtml(`posts/${FOMO_POST_SLUG}/index.html`);

    expect(html).toContain(
      `<title>${FOMO_POST_TITLE} · ${siteConfig.title}</title>`,
    );
    expect(html).not.toMatch(/data-toc-desktop/);
    expect(html).not.toMatch(/data-toc-mobile/);
    expect(html).toContain(`href="/posts/${STRESS_POST_SLUG}"`);
    expect(html).toContain(`href="/posts/${SPRING_POST_SLUG}"`);
  });

  it("removes all built-in demo routes from dist/posts/", () => {
    for (const removedSlug of [
      "editorial-paper-writing",
      "technical-writing-showcase",
      "draft-writing-template",
    ]) {
      expect(
        existsSync(path.join(distDir, "posts", removedSlug, "index.html")),
      ).toBe(false);
    }
  });
});

describe("static build output: homepage latest posts", () => {
  const siteConfig = loadSiteConfig();

  it("renders 最新文章 section on homepage in newest-first order with metadata and no demo leakage", () => {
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
    expect(sectionHtml).toContain(`href="/posts/${STRESS_POST_SLUG}"`);
    expect(sectionHtml).toContain(STRESS_POST_TITLE);
    expect(sectionHtml).toContain(`href="/posts/${FOMO_POST_SLUG}"`);
    expect(sectionHtml).toContain(FOMO_POST_TITLE);
    expect(sectionHtml).toContain(`href="/posts/${SPRING_POST_SLUG}"`);
    expect(sectionHtml).toContain(SPRING_POST_TITLE);
    expect(sectionHtml).toContain("2026-08-03");
    expect(sectionHtml).toContain(
      `href="/categories/${encodeURIComponent("技术")}"`,
    );
    expect(sectionHtml).toContain(`href="/tags/Spring"`);
    expect(sectionHtml).toMatch(/约\s*\d+\s*分钟/);

    const postArticles = sectionHtml.match(/<article\b/g) ?? [];
    expect(postArticles.length).toBeGreaterThanOrEqual(3);
    expect(postArticles.length).toBeLessThanOrEqual(
      siteConfig.pagination.homePostsCount,
    );

    const stressIdx = sectionHtml.indexOf(`href="/posts/${STRESS_POST_SLUG}"`);
    const fomoIdx = sectionHtml.indexOf(`href="/posts/${FOMO_POST_SLUG}"`);
    const springIdx = sectionHtml.indexOf(`href="/posts/${SPRING_POST_SLUG}"`);
    expect(stressIdx).toBeGreaterThan(-1);
    expect(fomoIdx).toBeGreaterThan(stressIdx);
    expect(springIdx).toBeGreaterThan(fomoIdx);

    expect(html).not.toContain("editorial-paper-writing");
    expect(html).not.toContain("technical-writing-showcase");
    expect(html).not.toContain("draft-writing-template");
  });
});
