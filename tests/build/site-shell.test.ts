import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { loadSiteConfig } from "../../src/lib/site-config";
import { DIST_DIR as distDir, readDistHtml } from "./helpers";

describe("static build output: homepage shell", () => {
  const siteConfig = loadSiteConfig();

  it("builds / with zh-CN language, canonical URL from site.config.yml, posts-first layout, and YAML-driven social links", () => {
    const html = readDistHtml("index.html");

    expect(html).toMatch(/<html[^>]*\blang="zh-CN"/);
    expect(html).toContain(`<title>${siteConfig.title}`);

    const expectedCanonical = new URL("/", siteConfig.siteUrl).href;
    expect(html).toContain(
      `<link rel="canonical" href="${expectedCanonical}">`,
    );

    expect(html).toContain(siteConfig.author.name);
    expect(html).not.toContain('id="author-intro-heading"');
    expect(html).toContain('id="latest-posts-heading"');
    if (siteConfig.subtitle) {
      expect(html).toContain("data-site-epigraph");
      expect(html).toContain(siteConfig.subtitle);
    }

    for (const social of siteConfig.socials) {
      expect(html).toContain(`href="${social.href}"`);
      expect(html).toContain(social.label);
    }
  });

  it("renders semantic landmarks and YAML-configured navigation links", () => {
    const html = readDistHtml("index.html");

    expect(html).toMatch(/<header[\s>]/);
    expect(html).toMatch(/<nav[\s>]/);
    expect(html).toMatch(/<main[\s>]/);
    expect(html).toMatch(/<footer[\s>]/);

    for (const navItem of siteConfig.nav) {
      expect(html).toContain(`href="${navItem.href}"`);
      expect(html).toContain(navItem.label);
    }
  });

  it("includes a synchronous inline anti-FOUC theme script in <head> and a theme toggle button", () => {
    const html = readDistHtml("index.html");
    const headMatch = html.match(/<head[^>]*>([\s\S]*?)<\/head>/i);
    expect(headMatch).not.toBeNull();

    const headContent = headMatch?.[1] ?? "";
    expect(headContent).toMatch(
      /<script\b[^>]*>[\s\S]*?localStorage[\s\S]*?prefers-color-scheme:\s*dark[\s\S]*?<\/script>/,
    );

    expect(html).toMatch(/<button[^>]*data-theme-toggle/);
    expect(html).toMatch(/<button[^>]*data-mobile-menu-toggle/);
  });

  it("renders inline Winkfold avatar in header and emits matching /favicon.svg", () => {
    const html = readDistHtml("index.html");
    expect(html).toContain("data-site-avatar");
    expect(html).toContain(`data-wf-pack="${siteConfig.siteAvatar.variant}"`);

    const faviconSvg = readDistHtml("favicon.svg");
    expect(faviconSvg).toMatch(/^<svg\b/);
    expect(faviconSvg).toContain(
      `data-wf-pack="${siteConfig.siteAvatar.variant}"`,
    );
  });

  it("uses zero external webfont CDNs and zero frontend UI framework runtimes", () => {
    const html = readDistHtml("index.html");

    expect(html).not.toMatch(
      /fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.jsdelivr\.net|unpkg\.com/i,
    );
    expect(html).not.toMatch(/react-dom|preact|svelte|vue/i);
  });
});

describe("static build output: error page and removed routes", () => {
  const siteConfig = loadSiteConfig();

  it("does not generate removed /memos or /posts index routes", () => {
    expect(existsSync(path.join(distDir, "memos", "index.html"))).toBe(false);
    expect(existsSync(path.join(distDir, "posts", "index.html"))).toBe(false);
  });

  it("builds /about with canonical SEO metadata, the interactive 3D two-cat stage, and profiles excluded from Pagefind", () => {
    const html = readDistHtml("about/index.html");
    const expectedCanonical = new URL("/about", siteConfig.siteUrl).href;

    expect(html).toContain(`<title>关于 · ${siteConfig.title}</title>`);
    expect(html).toContain(
      `<link rel="canonical" href="${expectedCanonical}">`,
    );
    expect(html).toContain("data-cat-chase-stage");
    expect(html).toContain("data-cat-canvas-host");
    expect(html).toContain("纯蓝英短");
    expect(html).toContain("蓝白英短");
    expect(html).not.toContain("data-pagefind-body");
    expect(html).not.toMatch(/react-dom|preact|svelte|vue/i);
  });

  it("builds a styled /404.html page with navigation links and search trigger excluded from Pagefind", () => {
    const html = readDistHtml("404.html");

    expect(html).toContain(`<title>页面未找到 · ${siteConfig.title}</title>`);
    expect(html).toContain('<meta name="robots" content="noindex, nofollow">');
    expect(html).not.toContain('<link rel="canonical"');
    expect(html).toContain('href="/"');
    expect(html).toContain('href="/archive"');
    expect(html).toContain("data-search-trigger");
    expect(html).not.toContain("data-pagefind-body");
  });

  it("emits WebSite JSON-LD on homepage and omits KaTeX CSS on non-math pages", () => {
    const html = readDistHtml("index.html");
    expect(html).toContain('type="application/ld+json"');
    expect(html).toContain('"@type":"WebSite"');
    expect(html).not.toContain("KatexStyles");
  });
});
