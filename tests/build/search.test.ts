import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { DIST_DIR as distDir, readDistHtml } from "./helpers";

const pagefindDir = path.join(distDir, "pagefind");

interface PagefindEntryManifest {
  version: string;
  languages: Record<
    string,
    {
      hash: string;
      wasm: string | null;
      page_count: number;
    }
  >;
}

interface PagefindFragment {
  url: string;
  content: string;
  word_count: number;
  meta: Record<string, string>;
}

const STRESS_POST_URL = "/posts/tools-for-managing-stress/";
const STRESS_POST_TITLE = "管理压力和焦虑的工具 | Huberman Lab Essentials";
const FOMO_POST_URL = "/posts/my-fomo/";
const FOMO_POST_TITLE = "我的FOMO";
const SPRING_POST_URL = "/posts/spring-common-annotations/";
const SPRING_POST_TITLE = "Spring 常用注解总结";

function readIndexedFragments(): PagefindFragment[] {
  const fragmentDir = path.join(pagefindDir, "fragment");
  expect(
    existsSync(fragmentDir),
    "Expected dist/pagefind/fragment directory to exist",
  ).toBe(true);

  const files = readdirSync(fragmentDir).filter((file) =>
    file.endsWith(".pf_fragment"),
  );
  return files.map((file) => {
    const raw = gunzipSync(readFileSync(path.join(fragmentDir, file))).toString(
      "utf-8",
    );
    const jsonStart = raw.indexOf("{");
    expect(jsonStart).toBeGreaterThan(-1);
    return JSON.parse(raw.slice(jsonStart)) as PagefindFragment;
  });
}

function normalizeSegmentedText(text: string): string {
  return text.replaceAll("\u200b", "");
}

describe("static build output: Pagefind Chinese search index", () => {
  it("generates dist/pagefind/pagefind.js and zh-cn entry manifest after pnpm build", () => {
    const pagefindJsPath = path.join(pagefindDir, "pagefind.js");
    const entryJsonPath = path.join(pagefindDir, "pagefind-entry.json");

    expect(
      existsSync(pagefindJsPath),
      'Expected dist/pagefind/pagefind.js to exist (run "pnpm build" first)',
    ).toBe(true);
    expect(
      existsSync(entryJsonPath),
      'Expected dist/pagefind/pagefind-entry.json to exist (run "pnpm build" first)',
    ).toBe(true);

    const manifest = JSON.parse(
      readFileSync(entryJsonPath, "utf-8"),
    ) as PagefindEntryManifest;

    expect(manifest.languages).toBeDefined();
    expect(manifest.languages["zh-cn"]).toBeDefined();

    const zhEntry = manifest.languages["zh-cn"];
    expect(zhEntry?.page_count).toBeGreaterThanOrEqual(3);
    expect(zhEntry?.hash).toMatch(/^zh-cn_/);

    const metaPath = path.join(
      pagefindDir,
      `pagefind.${zhEntry?.hash}.pf_meta`,
    );
    expect(
      existsSync(metaPath),
      `Expected Chinese Pagefind index metadata ${metaPath} to exist`,
    ).toBe(true);

    const wasmName = zhEntry?.wasm ?? "unknown";
    const wasmPath = path.join(pagefindDir, `wasm.${wasmName}.pagefind`);
    expect(
      existsSync(wasmPath),
      `Expected Pagefind WASM runtime ${wasmPath} to exist`,
    ).toBe(true);
  });

  it("indexes only published post detail pages, excluding shell pages and chrome noise", () => {
    const fragments = readIndexedFragments();
    const indexedUrls = fragments.map((fragment) => fragment.url);

    expect(indexedUrls.length).toBeGreaterThanOrEqual(3);
    for (const url of indexedUrls) {
      expect(url).toMatch(/^\/posts\/[^/]+\/$/);
    }

    expect(indexedUrls).not.toContain("/");
    expect(indexedUrls).not.toContain("/posts/");
    expect(indexedUrls).not.toContain("/memos/");
    expect(indexedUrls).not.toContain("/about/");
    expect(indexedUrls).not.toContain("/archive/");
    expect(indexedUrls).not.toContain("/categories/");
    expect(indexedUrls).not.toContain("/tags/");

    const stressPost = fragments.find((f) => f.url === STRESS_POST_URL);
    expect(stressPost).toBeDefined();
    expect(stressPost?.meta.type).toBe("文章");
    expect(stressPost?.meta.title).toBe(STRESS_POST_TITLE);

    const stressText = normalizeSegmentedText(stressPost?.content ?? "");
    expect(stressText).toContain("生理性叹气");
    expect(stressText).toContain("副交感神经");
    expect(stressText).not.toContain("跳至正文");
    expect(stressText).not.toMatch(/\d+\s*节/);
    expect(stressText.split("什么是压力")).toHaveLength(2);

    const fomoPost = fragments.find((f) => f.url === FOMO_POST_URL);
    expect(fomoPost).toBeDefined();
    expect(fomoPost?.meta.type).toBe("文章");
    expect(fomoPost?.meta.title).toBe(FOMO_POST_TITLE);
    expect(normalizeSegmentedText(fomoPost?.content ?? "")).toContain("FOMO");

    const springPost = fragments.find((f) => f.url === SPRING_POST_URL);
    expect(springPost).toBeDefined();
    expect(springPost?.meta.type).toBe("文章");
    expect(springPost?.meta.title).toBe(SPRING_POST_TITLE);
    const springText = normalizeSegmentedText(springPost?.content ?? "");
    expect(springText).toContain("Spring");
    expect(springText).toContain("Component");
    expect(springText).not.toContain("跳至正文");
  });

  it("marks data-pagefind-body only on post detail pages, with data-pagefind-ignore on chrome regions", () => {
    const homeHtml = readDistHtml("index.html");
    const archiveHtml = readDistHtml("archive/index.html");
    const stressHtml = readDistHtml(
      `posts/tools-for-managing-stress/index.html`,
    );
    const springHtml = readDistHtml(
      `posts/spring-common-annotations/index.html`,
    );

    expect(homeHtml).not.toContain("data-pagefind-body");
    expect(archiveHtml).not.toContain("data-pagefind-body");

    expect(stressHtml).toContain("data-pagefind-body");
    expect(stressHtml).toMatch(/data-pagefind-meta="[^"]*type:文章/);
    expect(stressHtml).toMatch(/<header\b[^>]*data-pagefind-ignore/);
    expect(stressHtml).toMatch(/<footer\b[^>]*data-pagefind-ignore/);
    expect(stressHtml).toMatch(
      /<details\b[^>]*data-toc-mobile[^>]*data-pagefind-ignore|<details\b[^>]*data-pagefind-ignore[^>]*data-toc-mobile/,
    );

    expect(springHtml).toContain("data-pagefind-body");
    expect(springHtml).toMatch(
      /<div\b[^>]*class="code-block-header"[^>]*data-pagefind-ignore/,
    );
  });

  it("renders accessible search trigger in header and native <dialog> modal excluded from Pagefind index", () => {
    for (const routeHtmlPath of [
      "index.html",
      "posts/tools-for-managing-stress/index.html",
      "archive/index.html",
    ]) {
      const html = readDistHtml(routeHtmlPath);

      expect(html).toMatch(
        /<button\b[^>]*data-search-trigger[^>]*aria-controls="site-search-dialog"|<button\b[^>]*aria-controls="site-search-dialog"[^>]*data-search-trigger/,
      );
      expect(html).toContain("⌘K");

      expect(html).toMatch(
        /<dialog\b[^>]*id="site-search-dialog"[^>]*data-pagefind-ignore|<dialog\b[^>]*data-pagefind-ignore[^>]*id="site-search-dialog"/,
      );
      expect(html).toMatch(
        /<input\b[^>]*type="search"[^>]*data-search-input|<input\b[^>]*data-search-input[^>]*type="search"/,
      );
      expect(html).toMatch(/<button\b[^>]*data-search-close/);
      expect(html).toMatch(
        /data-search-status[^>]*aria-live="polite"|aria-live="polite"[^>]*data-search-status/,
      );
      expect(html).toMatch(/data-search-results/);

      expect(html).not.toMatch(/react-dom|preact|svelte|vue/i);
    }

    const fragments = readIndexedFragments();
    for (const fragment of fragments) {
      const text = normalizeSegmentedText(fragment.content);
      expect(text).not.toContain("站内全文搜索");
      expect(text).not.toContain("输入关键词搜索");
    }

    const homeHtml = readDistHtml("index.html");
    const astroDir = path.join(distDir, "_astro");
    const jsBundles = existsSync(astroDir)
      ? readdirSync(astroDir)
          .filter((f) => f.endsWith(".js"))
          .map((f) => readFileSync(path.join(astroDir, f), "utf-8"))
      : [];
    const combinedClientCode = `${homeHtml}\n${jsBundles.join("\n")}`;
    expect(combinedClientCode).toContain("/pagefind/pagefind.js");
  });
});
