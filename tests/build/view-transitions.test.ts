import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const distDir = path.resolve(process.cwd(), "dist");

function readDistHtml(relativePath: string): string {
  const fullPath = path.join(distDir, relativePath);
  expect(
    existsSync(fullPath),
    `Expected built file ${relativePath} to exist in dist/ (run "pnpm build" first)`,
  ).toBe(true);
  return readFileSync(fullPath, "utf-8");
}

const CORE_ROUTES = [
  "index.html",
  "posts/index.html",
  "posts/editorial-paper-writing/index.html",
  "posts/technical-writing-showcase/index.html",
  "memos/index.html",
  "categories/index.html",
  "tags/index.html",
  "archive/index.html",
  "about/index.html",
] as const;

describe("static build output: Astro View Transitions (ClientRouter)", () => {
  it("emits ClientRouter view-transitions metadata in <head> across all core routes", () => {
    for (const routeFile of CORE_ROUTES) {
      const html = readDistHtml(routeFile);
      const headMatch = html.match(/<head[^>]*>([\s\S]*?)<\/head>/i);
      expect(headMatch, `Expected <head> in ${routeFile}`).not.toBeNull();

      const headHtml = headMatch?.[1] ?? "";
      expect(
        headHtml,
        `Expected astro-view-transitions-enabled meta in ${routeFile}`,
      ).toMatch(
        /<meta\b[^>]*name="astro-view-transitions-enabled"[^>]*content="true"|<meta\b[^>]*content="true"[^>]*name="astro-view-transitions-enabled"/,
      );
      expect(
        headHtml,
        `Expected astro-view-transitions-fallback meta in ${routeFile}`,
      ).toMatch(/<meta\b[^>]*name="astro-view-transitions-fallback"/);
    }
  });

  it("wires synchronous anti-FOUC dark theme sync across astro:before-swap in <head> without introducing UI frameworks", () => {
    const html = readDistHtml("index.html");
    const headMatch = html.match(/<head[^>]*>([\s\S]*?)<\/head>/i);
    expect(headMatch).not.toBeNull();
    const headHtml = headMatch?.[1] ?? "";

    expect(headHtml).toMatch(
      /<script\b[^>]*>[\s\S]*?astro:before-swap[\s\S]*?newDocument[\s\S]*?<\/script>/,
    );
    expect(html).not.toMatch(/react-dom|preact|svelte|vue/i);
  });
});
