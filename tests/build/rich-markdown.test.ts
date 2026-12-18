import { describe, expect, it } from "vitest";
import { hasMathContent } from "../../src/lib/post-utils";
import { loadPublishedPosts } from "../helpers/published-posts";
import { readDistHtml } from "./helpers";

describe("static build output: rich markdown rendering on published posts", () => {
  const publishedPosts = loadPublishedPosts();

  it("renders Shiki dual-theme code blocks with language badges and copy buttons on posts containing fenced code", () => {
    const codePosts = publishedPosts.filter((post) => post.hasFencedCode);

    for (const post of codePosts) {
      const html = readDistHtml(post.distHtmlPath);

      expect(html).toContain("astro-code");
      expect(html).toContain("--shiki-light:");
      expect(html).toContain("--shiki-dark:");
      expect(html).toContain("--shiki-light-bg:");
      expect(html).toContain("--shiki-dark-bg:");

      expect(html).toMatch(
        /<div\b[^>]*data-code-block[^>]*>[\s\S]*?<span\b[^>]*data-code-lang[^>]*>[^<]+<\/span>[\s\S]*?<button\b[^>]*data-code-copy[^>]*>[\s\S]*?复制[\s\S]*?<\/button>/,
      );
    }
  });

  it("renders tables, blockquotes, and zero external CDN links across published posts", () => {
    for (const post of publishedPosts) {
      const html = readDistHtml(post.distHtmlPath);

      if (post.hasTable) {
        expect(html).toMatch(/<table[\s>]/);
      }
      if (post.hasBlockquote) {
        expect(html).toMatch(/<blockquote[\s>]/);
      }
      expect(html).not.toMatch(
        /cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com/i,
      );
    }
  });

  it("keeps non-Mermaid pages completely free of Mermaid containers or preloads", () => {
    const nonMermaidPages = [
      "archive/index.html",
      ...publishedPosts
        .filter((post) => !post.hasMermaid)
        .map((post) => post.distHtmlPath),
    ];

    for (const nonMermaidPage of nonMermaidPages) {
      const html = readDistHtml(nonMermaidPage);
      expect(html).not.toContain("data-mermaid-diagram");
      expect(html).not.toContain("data-mermaid-source");
      expect(html).not.toMatch(
        /<(?:script|link)\b[^>]*\b(?:src|href)="[^"]*mermaid[^"]*"/i,
      );
    }
  });

  it("loads KaTeX CSS on demand only on posts containing math formulas", () => {
    for (const post of publishedPosts) {
      const html = readDistHtml(post.distHtmlPath);
      if (hasMathContent(post.body)) {
        expect(html).toContain("KaTeX_Main");
      } else {
        expect(html).not.toContain("KaTeX_Main");
        expect(html).not.toContain("KatexStyles");
      }
    }
  });
});
