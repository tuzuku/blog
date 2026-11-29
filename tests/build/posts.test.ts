import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { loadSiteConfig } from "../../src/lib/site-config";
import { DIST_DIR as distDir, readDistHtml } from "./helpers";

const DEMO_POST_SLUG = "editorial-paper-writing";
const DEMO_POST_TITLE = "用温暖纸张风搭建纯静态中文技术博客";
const SECOND_POST_SLUG = "technical-writing-showcase";
const SECOND_POST_TITLE =
  "技术写作排版全特性展示：代码、提示框、数学公式与图表";
const DRAFT_POST_SLUG = "draft-writing-template";
const DRAFT_POST_TITLE = "草稿写作模板";

describe("static build output: post detail page (/posts/<slug>)", () => {
  const siteConfig = loadSiteConfig();

  it("builds stable permalink /posts/<slug> with title, summary, dates, reading stats, category, and tags", () => {
    const html = readDistHtml(`posts/${DEMO_POST_SLUG}/index.html`);

    expect(html).toContain(
      `<title>${DEMO_POST_TITLE} · ${siteConfig.title}</title>`,
    );

    const canonicalMatch = html.match(/<link rel="canonical" href="([^"]+)">/);
    expect(canonicalMatch).not.toBeNull();
    expect(canonicalMatch?.[1]?.replace(/\/$/, "")).toBe(
      new URL(`/posts/${DEMO_POST_SLUG}`, siteConfig.siteUrl).href.replace(
        /\/$/,
        "",
      ),
    );

    // PubDate and updatedDate
    expect(html).toContain("2026-03-15");
    expect(html).toContain("2026-03-20");
    // Word count and estimated reading time
    expect(html).toMatch(/共\s*\d+\s*字/);
    expect(html).toMatch(/约\s*\d+\s*分钟/);
    // Category and tag links
    expect(html).toContain(`href="/categories/${encodeURIComponent("技术")}"`);
    expect(html).toContain(`href="/tags/Astro"`);
    expect(html).toContain(`href="/tags/${encodeURIComponent("排版")}"`);
    // Active nav marks 文章
    expect(html).toMatch(/<a[^>]*href="\/posts"[^>]*aria-current="page"/);
    // Adjacent navigation points to Demo Post #2 as next post
    expect(html).toMatch(
      new RegExp(
        `<a[^>]*href="/posts/${SECOND_POST_SLUG}"[^>]*rel="next"|<a[^>]*rel="next"[^>]*href="/posts/${SECOND_POST_SLUG}"`,
      ),
    );
  });

  it("renders matching heading IDs and desktop + mobile table of contents anchors", () => {
    const html = readDistHtml(`posts/${DEMO_POST_SLUG}/index.html`);

    // Desktop and mobile TOC landmarks present
    expect(html).toMatch(/data-toc-desktop/);
    expect(html).toMatch(/<details[^>]*data-toc-mobile/);

    const desktopTocMatch = html.match(
      /<nav[^>]*data-toc-desktop[^>]*>([\s\S]*?)<\/nav>/,
    );
    expect(desktopTocMatch).not.toBeNull();
    const tocLinks = [
      ...(desktopTocMatch?.[1] ?? "").matchAll(/href="#([^"]+)"/g),
    ].map((match) => match[1]);

    // Demo post has multi-level headings (at least 4 TOC items)
    expect(tocLinks.length).toBeGreaterThanOrEqual(4);

    // Every TOC anchor target exists as an id on an H2/H3 heading in the article
    for (const anchor of tocLinks) {
      expect(html).toMatch(new RegExp(`<h[23][^>]*\\bid="${anchor}"`));
    }
  });

  it("optimizes co-located local images through Astro's asset pipeline into dist/_astro/", () => {
    const html = readDistHtml(`posts/${DEMO_POST_SLUG}/index.html`);

    const imgTags = html.match(/<img\b[^>]*>/g) ?? [];
    const optimizedImg = imgTags.find((tag) =>
      /\bsrc="\/_astro\/[^"]+"/.test(tag),
    );
    expect(
      optimizedImg,
      'Expected an Astro-optimized <img src="/_astro/..."> in demo post detail HTML',
    ).toBeDefined();

    const srcMatch = optimizedImg?.match(/\bsrc="(\/_astro\/[^"]+)"/);
    const altMatch = optimizedImg?.match(/\balt="([^"]+)"/);
    expect(altMatch?.[1]).toBe("温暖纸张社论阅读版式示意");

    const assetSrc = srcMatch?.[1] ?? "";
    expect(assetSrc).toMatch(/\.webp$/i);
    const assetDiskPath = path.join(distDir, assetSrc.replace(/^\//, ""));
    expect(
      existsSync(assetDiskPath),
      `Expected optimized asset ${assetSrc} to exist in dist/`,
    ).toBe(true);

    // Responsive srcset and sizes attributes with real built width variants
    const srcsetMatch = optimizedImg?.match(/\bsrcset="([^"]+)"/);
    expect(
      srcsetMatch,
      "Expected responsive srcset attribute on local optimized image",
    ).not.toBeNull();
    const candidates = (srcsetMatch?.[1] ?? "")
      .split(",")
      .map((entry) => entry.trim())
      .filter(Boolean);
    expect(candidates.length).toBeGreaterThanOrEqual(2);
    for (const candidate of candidates) {
      const [candidateSrc, descriptor] = candidate.split(/\s+/);
      expect(candidateSrc).toMatch(/^\/_astro\/.+\.webp$/i);
      expect(descriptor).toMatch(/^\d+w$/);
      expect(
        existsSync(path.join(distDir, (candidateSrc ?? "").replace(/^\//, ""))),
        `Expected responsive variant ${candidateSrc} to exist in dist/`,
      ).toBe(true);
    }

    const sizesMatch = optimizedImg?.match(/\bsizes="([^"]+)"/);
    expect(
      sizesMatch?.[1],
      "Expected responsive sizes attribute on local optimized image",
    ).toMatch(/\d+px/);

    expect(html).not.toMatch(/src="https?:\/\/[^"]+\.(png|jpg|jpeg|webp)"/i);
  });

  it("excludes draft: true posts completely from built detail routes", () => {
    const draftDetailPath = path.join(
      distDir,
      "posts",
      DRAFT_POST_SLUG,
      "index.html",
    );
    expect(existsSync(draftDetailPath)).toBe(false);

    const demoHtml = readDistHtml(`posts/${DEMO_POST_SLUG}/index.html`);
    expect(demoHtml).not.toContain(DRAFT_POST_SLUG);
    expect(demoHtml).not.toContain(DRAFT_POST_TITLE);
  });
});

describe("static build output: homepage latest posts & /posts paginated list", () => {
  const siteConfig = loadSiteConfig();

  it("renders 最新文章 section on homepage with post metadata, links, pinned indicator, and no draft leakage", () => {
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
    expect(sectionHtml).toContain(`href="/posts"`);
    expect(sectionHtml).toContain(`href="/posts/${DEMO_POST_SLUG}"`);
    expect(sectionHtml).toContain(DEMO_POST_TITLE);
    expect(sectionHtml).toContain("2026-03-15");
    expect(sectionHtml).toContain("置顶");
    expect(sectionHtml).toContain(
      `href="/categories/${encodeURIComponent("技术")}"`,
    );
    expect(sectionHtml).toContain(`href="/tags/Astro"`);
    expect(sectionHtml).toMatch(/约\s*\d+\s*分钟/);

    // Respects homePostsCount upper bound
    const postArticles = sectionHtml.match(/<article\b/g) ?? [];
    expect(postArticles.length).toBeGreaterThanOrEqual(2);
    expect(postArticles.length).toBeLessThanOrEqual(
      siteConfig.pagination.homePostsCount,
    );

    // Pinned post (2026-03-15) renders BEFORE newer non-pinned post (2026-03-22)
    const pinnedIdx = sectionHtml.indexOf(`href="/posts/${DEMO_POST_SLUG}"`);
    const newerRegularIdx = sectionHtml.indexOf(
      `href="/posts/${SECOND_POST_SLUG}"`,
    );
    expect(pinnedIdx).toBeGreaterThan(-1);
    expect(newerRegularIdx).toBeGreaterThan(-1);
    expect(pinnedIdx).toBeLessThan(newerRegularIdx);
    expect(sectionHtml).toContain(SECOND_POST_TITLE);

    // Draft post must never leak onto homepage
    expect(html).not.toContain(DRAFT_POST_SLUG);
    expect(html).not.toContain(DRAFT_POST_TITLE);
  });

  it("builds /posts list page with active nav, published post metadata, pinned-first order, and no draft leakage", () => {
    const html = readDistHtml("posts/index.html");

    expect(html).toContain(`<title>文章 · ${siteConfig.title}</title>`);
    expect(html).toMatch(/<a[^>]*href="\/posts"[^>]*aria-current="page"/);
    expect(html).toMatch(/<h1[\s>][\s\S]*?文章[\s\S]*?<\/h1>/);

    expect(html).toContain(`href="/posts/${DEMO_POST_SLUG}"`);
    expect(html).toContain(DEMO_POST_TITLE);
    expect(html).toContain("2026-03-15");
    expect(html).toContain("置顶");
    expect(html).toContain(`href="/categories/${encodeURIComponent("技术")}"`);
    expect(html).toContain(`href="/tags/Astro"`);
    expect(html).toMatch(/约\s*\d+\s*分钟/);

    // Respects postsPerPage upper bound
    const postArticles = html.match(/<article\b/g) ?? [];
    expect(postArticles.length).toBeGreaterThanOrEqual(2);
    expect(postArticles.length).toBeLessThanOrEqual(
      siteConfig.pagination.postsPerPage,
    );

    // Pinned post (2026-03-15) renders BEFORE newer non-pinned post (2026-03-22)
    const pinnedIdx = html.indexOf(`href="/posts/${DEMO_POST_SLUG}"`);
    const newerRegularIdx = html.indexOf(`href="/posts/${SECOND_POST_SLUG}"`);
    expect(pinnedIdx).toBeGreaterThan(-1);
    expect(newerRegularIdx).toBeGreaterThan(-1);
    expect(pinnedIdx).toBeLessThan(newerRegularIdx);
    expect(html).toContain(SECOND_POST_TITLE);

    // Draft post must never leak onto /posts
    expect(html).not.toContain(DRAFT_POST_SLUG);
    expect(html).not.toContain(DRAFT_POST_TITLE);
  });
});
