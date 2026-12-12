import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { loadPublishedPosts } from "../helpers/published-posts";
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
  const publishedPosts = loadPublishedPosts();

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
    expect(zhEntry?.page_count).toBe(publishedPosts.length);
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

  it("indexes every published post detail page and excludes shell pages and chrome noise", () => {
    const fragments = readIndexedFragments();
    const indexedUrls = fragments.map((fragment) => fragment.url);

    expect(indexedUrls).toHaveLength(publishedPosts.length);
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

    for (const post of publishedPosts) {
      const expectedUrl = `${post.url}/`;
      const fragment = fragments.find((item) => item.url === expectedUrl);
      expect(
        fragment,
        `Expected Pagefind fragment for ${expectedUrl}`,
      ).toBeDefined();
      expect(fragment?.meta.type).toBe("文章");
      expect(fragment?.meta.title).toBe(post.data.title);

      const text = normalizeSegmentedText(fragment?.content ?? "");
      expect(text.length).toBeGreaterThan(0);
      expect(text).not.toContain("跳至正文");
      expect(text).not.toContain("站内全文搜索");
      expect(text).not.toContain("输入关键词搜索");
    }
  });

  it("marks data-pagefind-body only on post detail pages, with data-pagefind-ignore on chrome regions", () => {
    const homeHtml = readDistHtml("index.html");
    const archiveHtml = readDistHtml("archive/index.html");

    expect(homeHtml).not.toContain("data-pagefind-body");
    expect(archiveHtml).not.toContain("data-pagefind-body");

    for (const post of publishedPosts) {
      const postHtml = readDistHtml(post.distHtmlPath);
      expect(postHtml).toContain("data-pagefind-body");
      expect(postHtml).toMatch(/data-pagefind-meta="[^"]*type:文章/);
      expect(postHtml).toMatch(/<header\b[^>]*data-pagefind-ignore/);
      expect(postHtml).toMatch(/<footer\b[^>]*data-pagefind-ignore/);

      if (postHtml.includes("data-toc-mobile")) {
        expect(postHtml).toMatch(
          /<details\b[^>]*data-toc-mobile[^>]*data-pagefind-ignore|<details\b[^>]*data-pagefind-ignore[^>]*data-toc-mobile/,
        );
      }

      if (post.hasFencedCode) {
        expect(postHtml).toMatch(
          /<div\b[^>]*class="code-block-header"[^>]*data-pagefind-ignore/,
        );
      }
    }
  });

  it("renders accessible search trigger in header and native <dialog> modal excluded from Pagefind index", () => {
    const firstPost = publishedPosts[0];
    const routesToCheck = [
      "index.html",
      "archive/index.html",
      ...(firstPost ? [firstPost.distHtmlPath] : []),
    ];

    for (const routeHtmlPath of routesToCheck) {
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
