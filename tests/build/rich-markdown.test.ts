import { describe, expect, it } from "vitest";
import { loadSiteConfig } from "../../src/lib/site-config";
import { readDistHtml } from "./helpers";

const SPRING_SLUG = "spring-common-annotations";
const SPRING_TITLE = "Spring 常用注解总结";
const STRESS_SLUG = "tools-for-managing-stress";

describe("static build output: rich markdown rendering on published posts", () => {
  const siteConfig = loadSiteConfig();

  it("builds /posts/spring-common-annotations with multi-level TOC anchors and adjacent navigation", () => {
    const html = readDistHtml(`posts/${SPRING_SLUG}/index.html`);

    expect(html).toContain(
      `<title>${SPRING_TITLE} · ${siteConfig.title}</title>`,
    );
    expect(html).toMatch(
      /<a[^>]*href="\/posts\/[^"]+"[^>]*rel="(?:prev|next)"/,
    );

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

  it("renders Shiki dual-theme code blocks (Java & YAML) with language badges and copy buttons", () => {
    const html = readDistHtml(`posts/${SPRING_SLUG}/index.html`);

    expect(html).toContain("astro-code");
    expect(html).toContain("--shiki-light:");
    expect(html).toContain("--shiki-dark:");
    expect(html).toContain("--shiki-light-bg:");
    expect(html).toContain("--shiki-dark-bg:");

    expect(html).toMatch(
      /<div\b[^>]*data-code-block[^>]*data-language="java"[^>]*>[\s\S]*?<span\b[^>]*data-code-lang[^>]*>Java<\/span>[\s\S]*?<button\b[^>]*data-code-copy[^>]*>[\s\S]*?复制[\s\S]*?<\/button>/,
    );
    expect(html).toMatch(
      /<div\b[^>]*data-code-block[^>]*data-language="yaml"[^>]*>[\s\S]*?<span\b[^>]*data-code-lang[^>]*>YAML<\/span>/,
    );
  });

  it("renders tables, blockquotes, and zero external CDN links on /posts/tools-for-managing-stress", () => {
    const html = readDistHtml(`posts/${STRESS_SLUG}/index.html`);

    expect(html).toMatch(/<table[\s>]/);
    expect(html).toMatch(/<blockquote[\s>]/);
    expect(html).not.toMatch(
      /cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com/i,
    );
  });

  it("keeps non-Mermaid pages completely free of Mermaid containers or preloads", () => {
    for (const nonMermaidPage of [
      "archive/index.html",
      `posts/${STRESS_SLUG}/index.html`,
      `posts/${SPRING_SLUG}/index.html`,
    ]) {
      const html = readDistHtml(nonMermaidPage);
      expect(html).not.toContain("data-mermaid-diagram");
      expect(html).not.toContain("data-mermaid-source");
      expect(html).not.toMatch(
        /<(?:script|link)\b[^>]*\b(?:src|href)="[^"]*mermaid[^"]*"/i,
      );
    }
  });
});
