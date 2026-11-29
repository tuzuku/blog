import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { loadSiteConfig } from "../../src/lib/site-config";

const distDir = path.resolve(process.cwd(), "dist");

function readDistHtml(relativePath: string): string {
  const fullPath = path.join(distDir, relativePath);
  expect(
    existsSync(fullPath),
    `Expected built file ${relativePath} to exist in dist/ (run "pnpm build" first)`,
  ).toBe(true);
  return readFileSync(fullPath, "utf-8");
}

describe("static build output: homepage shell", () => {
  const siteConfig = loadSiteConfig();

  it("builds / with zh-CN language, canonical URL from site.config.yml, and YAML-driven author intro", () => {
    const html = readDistHtml("index.html");

    expect(html).toMatch(/<html[^>]*\blang="zh-CN"/);
    expect(html).toContain(`<title>${siteConfig.title}`);

    const expectedCanonical = new URL("/", siteConfig.siteUrl).href;
    expect(html).toContain(
      `<link rel="canonical" href="${expectedCanonical}">`,
    );

    expect(html).toContain(siteConfig.subtitle);
    expect(html).toContain(siteConfig.author.name);
    expect(html).toContain(siteConfig.author.bio);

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

  it("uses zero external webfont CDNs and zero frontend UI framework runtimes", () => {
    const html = readDistHtml("index.html");

    expect(html).not.toMatch(
      /fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.jsdelivr\.net|unpkg\.com/i,
    );
    expect(html).not.toMatch(/react-dom|preact|svelte|vue/i);
  });
});

describe("static build output: markdown-backed /about page", () => {
  const siteConfig = loadSiteConfig();

  it("builds /about with zh-CN language, canonical URL, active nav state, and Markdown-rendered content", () => {
    const html = readDistHtml("about/index.html");

    expect(html).toMatch(/<html[^>]*\blang="zh-CN"/);
    expect(html).toContain(`<title>关于 · ${siteConfig.title}</title>`);

    const canonicalMatch = html.match(/<link rel="canonical" href="([^"]+)">/);
    expect(canonicalMatch).not.toBeNull();
    expect(canonicalMatch?.[1]?.replace(/\/$/, "")).toBe(
      new URL("/about", siteConfig.siteUrl).href.replace(/\/$/, ""),
    );

    expect(html).toMatch(/<a[^>]*href="\/about"[^>]*aria-current="page"/);

    const mainMatch = html.match(/<main[^>]*>([\s\S]*?)<\/main>/i);
    expect(mainMatch).not.toBeNull();
    const mainContent = mainMatch?.[1] ?? "";

    expect(mainContent).toMatch(/<article[\s>]/);
    expect(mainContent).toContain("tuzuku");
    expect(mainContent).toMatch(/<h1[\s>][\s\S]*?关于[\s\S]*?<\/h1>/);
    expect(mainContent).toMatch(/<h2[\s>]/);
    expect(mainContent).toMatch(/<ul[\s>][\s\S]*?<li[\s>]/);
  });
});
