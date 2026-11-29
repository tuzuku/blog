import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { loadSiteConfig } from "../../src/lib/site-config";
import { DIST_DIR as distDir, readDistHtml } from "./helpers";

const astroAssetsDir = path.join(distDir, "_astro");

const SHOWCASE_SLUG = "technical-writing-showcase";
const SHOWCASE_TITLE = "技术写作排版全特性展示：代码、提示框、数学公式与图表";

describe("static build output: rich markdown showcase post (/posts/technical-writing-showcase)", () => {
  const siteConfig = loadSiteConfig();

  it("builds Demo Post #2 with multi-level TOC anchors and adjacent navigation to Demo Post #1", () => {
    const html = readDistHtml(`posts/${SHOWCASE_SLUG}/index.html`);

    expect(html).toContain(
      `<title>${SHOWCASE_TITLE} · ${siteConfig.title}</title>`,
    );
    expect(html).toContain('href="/posts/editorial-paper-writing"');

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

  it("renders Shiki dual-theme code blocks with language badges and copy buttons", () => {
    const html = readDistHtml(`posts/${SHOWCASE_SLUG}/index.html`);

    expect(html).toContain("astro-code");
    expect(html).toContain("--shiki-light:");
    expect(html).toContain("--shiki-dark:");
    expect(html).toContain("--shiki-light-bg:");
    expect(html).toContain("--shiki-dark-bg:");

    expect(html).toMatch(
      /<div\b[^>]*data-code-block[^>]*data-language="ts"[^>]*>[\s\S]*?<span\b[^>]*data-code-lang[^>]*>TypeScript<\/span>[\s\S]*?<button\b[^>]*data-code-copy[^>]*>[\s\S]*?复制[\s\S]*?<\/button>/,
    );
    expect(html).toMatch(
      /<div\b[^>]*data-code-block[^>]*data-language="bash"[^>]*>[\s\S]*?<span\b[^>]*data-code-lang[^>]*>Bash<\/span>/,
    );
  });

  it("renders all 5 semantic Callout containers (NOTE, TIP, IMPORTANT, WARNING, CAUTION)", () => {
    const html = readDistHtml(`posts/${SHOWCASE_SLUG}/index.html`);

    for (const type of ["note", "tip", "important", "warning", "caution"]) {
      expect(html).toMatch(
        new RegExp(`<aside\\b[^>]*data-callout="${type}"[^>]*>`),
      );
    }

    // Custom callout title & inline Markdown inside callout body
    expect(html).toMatch(
      /<aside\b[^>]*data-callout="tip"[^>]*>[\s\S]*?写作小技巧[\s\S]*?<\/aside>/,
    );
    expect(html).toMatch(
      /<aside\b[^>]*data-callout="note"[^>]*>[\s\S]*?<strong>加粗<\/strong>[\s\S]*?<code>行内代码<\/code>[\s\S]*?<\/aside>/,
    );

    expect(html).not.toContain("[!NOTE]");
    expect(html).not.toContain("[!TIP]");
    expect(html).not.toContain("[!IMPORTANT]");
    expect(html).not.toContain("[!WARNING]");
    expect(html).not.toContain("[!CAUTION]");
  });

  it("compiles inline and display LaTeX math to static KaTeX HTML with local bundled .woff2 fonts and zero external CDN links", () => {
    const html = readDistHtml(`posts/${SHOWCASE_SLUG}/index.html`);

    expect(html).toContain('class="katex"');
    expect(html).toContain('class="katex-display"');
    expect(html).not.toMatch(
      /cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com/i,
    );

    expect(existsSync(astroAssetsDir)).toBe(true);
    const assetFiles = readdirSync(astroAssetsDir);
    const katexWoff2Files = assetFiles.filter((file) =>
      /^KaTeX_.*\.woff2$/i.test(file),
    );
    expect(
      katexWoff2Files.length,
      "Expected KaTeX .woff2 fonts to be bundled locally in dist/_astro/",
    ).toBeGreaterThanOrEqual(5);

    const cssFiles = assetFiles.filter((file) => file.endsWith(".css"));
    expect(cssFiles.length).toBeGreaterThanOrEqual(1);
    const allCss = cssFiles
      .map((file) => readFileSync(path.join(astroAssetsDir, file), "utf-8"))
      .join("\n");
    expect(allCss).toContain(".katex-display");
    expect(allCss).toContain("KaTeX_");
    expect(allCss).not.toMatch(
      /cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com/i,
    );
  });

  it("preserves raw Mermaid source containers on Demo Post #2 while keeping non-Mermaid pages free of Mermaid markup or preloads", () => {
    const showcaseHtml = readDistHtml(`posts/${SHOWCASE_SLUG}/index.html`);
    const mermaidContainers = [
      ...showcaseHtml.matchAll(
        /<div\b[^>]*data-mermaid-diagram[^>]*data-mermaid-source="([^"]+)"[^>]*>/g,
      ),
    ];

    expect(mermaidContainers.length).toBeGreaterThanOrEqual(2);
    const combinedSources = mermaidContainers.map((m) => m[1]).join("\n");
    expect(combinedSources).toContain("flowchart");
    expect(combinedSources).toContain("sequenceDiagram");

    for (const nonMermaidPage of [
      "about/index.html",
      "posts/editorial-paper-writing/index.html",
    ]) {
      const html = readDistHtml(nonMermaidPage);
      expect(html).not.toContain("data-mermaid-diagram");
      expect(html).not.toContain("data-mermaid-source");
      expect(html).not.toMatch(
        /<(?:script|link)\b[^>]*\b(?:src|href)="[^"]*mermaid[^"]*"/i,
      );
    }

    // Mermaid itself is bundled locally into a lazy split chunk in dist/_astro/
    const assetFiles = readdirSync(astroAssetsDir);
    const mermaidChunks = assetFiles.filter((file) =>
      /mermaid.*\.js$/i.test(file),
    );
    expect(
      mermaidChunks.length,
      "Expected locally bundled lazy Mermaid JS chunk(s) in dist/_astro/",
    ).toBeGreaterThanOrEqual(1);
  });

  it("optimizes Demo Post #2's co-located local raster PNG to responsive WebP in dist/_astro/", () => {
    const html = readDistHtml(`posts/${SHOWCASE_SLUG}/index.html`);

    const imgTags = html.match(/<img\b[^>]*>/g) ?? [];
    const proseImg = imgTags.find((tag) =>
      /\balt="静态博客技术写作渲染管线示意"/.test(tag),
    );
    expect(proseImg).toBeDefined();

    const srcMatch = proseImg?.match(/\bsrc="(\/_astro\/[^"]+)"/);
    const assetSrc = srcMatch?.[1] ?? "";
    expect(assetSrc).toMatch(/\.webp$/i);
    expect(existsSync(path.join(distDir, assetSrc.replace(/^\//, "")))).toBe(
      true,
    );

    const srcsetMatch = proseImg?.match(/\bsrcset="([^"]+)"/);
    expect(srcsetMatch).not.toBeNull();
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
      ).toBe(true);
    }

    expect(proseImg).toMatch(/\bsizes="[^"]+"/);
  });
});
