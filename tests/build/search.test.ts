import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";

const distDir = path.resolve(process.cwd(), "dist");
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

const DEMO_POST_URL = "/posts/editorial-paper-writing/";
const DEMO_POST_TITLE = "用温暖纸张风搭建纯静态中文技术博客";
const SHOWCASE_POST_URL = "/posts/technical-writing-showcase/";
const SHOWCASE_POST_TITLE =
  "技术写作排版全特性展示：代码、提示框、数学公式与图表";
const DRAFT_POST_SLUG = "draft-writing-template";
const DRAFT_POST_TITLE = "草稿写作模板";
const MEMOS_URL = "/memos/";

function readDistHtml(relativePath: string): string {
  const fullPath = path.join(distDir, relativePath);
  expect(
    existsSync(fullPath),
    `Expected built file ${relativePath} to exist in dist/ (run "pnpm build" first)`,
  ).toBe(true);
  return readFileSync(fullPath, "utf-8");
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

  it("indexes only published post detail pages and memos timeline, excluding shell pages, chrome noise, and drafts", () => {
    const fragments = readIndexedFragments();
    const indexedUrls = fragments.map((fragment) => fragment.url);

    // Every indexed route must be either a published post detail page or /memos/
    expect(indexedUrls.length).toBeGreaterThanOrEqual(3);
    for (const url of indexedUrls) {
      expect(url).toMatch(/^\/(posts\/[^/]+\/|memos\/)$/);
    }

    // Non-body pages must never pollute search results
    expect(indexedUrls).not.toContain("/");
    expect(indexedUrls).not.toContain("/posts/");
    expect(indexedUrls).not.toContain("/about/");
    expect(indexedUrls).not.toContain("/archive/");
    expect(indexedUrls).not.toContain("/categories/");
    expect(indexedUrls).not.toContain("/tags/");

    // Draft post must never appear anywhere in the search index
    expect(indexedUrls).not.toContain(`/posts/${DRAFT_POST_SLUG}/`);
    for (const fragment of fragments) {
      const text = normalizeSegmentedText(fragment.content);
      expect(fragment.url).not.toContain(DRAFT_POST_SLUG);
      expect(fragment.meta.title ?? "").not.toContain(DRAFT_POST_TITLE);
      expect(text).not.toContain(DRAFT_POST_TITLE);
      expect(text).not.toContain("MDX 长文内容管线已就绪");
    }

    // Published demo post indexed with type:文章, clean title, Chinese/English keywords, and zero chrome noise
    const demoPost = fragments.find((f) => f.url === DEMO_POST_URL);
    expect(
      demoPost,
      `Expected ${DEMO_POST_URL} in Pagefind index`,
    ).toBeDefined();
    expect(demoPost?.meta.type).toBe("文章");
    expect(demoPost?.meta.title).toBe(DEMO_POST_TITLE);

    const postText = normalizeSegmentedText(demoPost?.content ?? "");
    expect(postText).toContain("温暖纸张");
    expect(postText).toContain("永久链接");
    expect(postText).toContain("Astro");
    expect(postText).not.toContain("跳至正文");
    expect(postText).not.toContain("返回全部文章");
    expect(postText).not.toContain("发布于");
    expect(postText).not.toMatch(/\d+\s*节/);
    // Heading appears only once (mobile TOC copy is ignored by Pagefind)
    expect(postText.split("为什么选择温暖纸张风")).toHaveLength(2);

    // Demo Post #2 (rich markdown showcase) indexed with type:文章 and zero code-header/mermaid fallback noise
    const showcasePost = fragments.find((f) => f.url === SHOWCASE_POST_URL);
    expect(
      showcasePost,
      `Expected ${SHOWCASE_POST_URL} in Pagefind index`,
    ).toBeDefined();
    expect(showcasePost?.meta.type).toBe("文章");
    expect(showcasePost?.meta.title).toBe(SHOWCASE_POST_TITLE);

    const showcaseText = normalizeSegmentedText(showcasePost?.content ?? "");
    expect(showcaseText).toContain("Shiki");
    expect(showcaseText).toContain("KaTeX");
    expect(showcaseText).toContain("Mermaid");
    expect(showcaseText).not.toContain("flowchart LR");
    expect(showcaseText).not.toContain("sequenceDiagram");
    expect(showcaseText).not.toContain("跳至正文");
    expect(showcaseText).not.toContain("返回全部文章");

    // Memos timeline indexed with type:动态, Chinese/English memo text, and zero filter/pagination chrome
    const memosPage = fragments.find((f) => f.url === MEMOS_URL);
    expect(memosPage, `Expected ${MEMOS_URL} in Pagefind index`).toBeDefined();
    expect(memosPage?.meta.type).toBe("动态");
    expect(memosPage?.meta.title).toBe("动态");

    const memosText = normalizeSegmentedText(memosPage?.content ?? "");
    expect(memosText).toContain("深模块");
    expect(memosText).toContain("纸质笔记");
    expect(memosText).toContain("Deep Modules");
    expect(memosText).not.toContain("跳至正文");
    expect(memosText).not.toContain("加载更多");
    expect(memosText).not.toContain("共 3 条记录");
  });

  it("marks data-pagefind-body only on post detail and memos list, with data-pagefind-ignore on chrome regions", () => {
    const homeHtml = readDistHtml("index.html");
    const postsListHtml = readDistHtml("posts/index.html");
    const aboutHtml = readDistHtml("about/index.html");
    const postDetailHtml = readDistHtml(
      "posts/editorial-paper-writing/index.html",
    );
    const showcaseDetailHtml = readDistHtml(
      "posts/technical-writing-showcase/index.html",
    );
    const memosHtml = readDistHtml("memos/index.html");

    expect(homeHtml).not.toContain("data-pagefind-body");
    expect(postsListHtml).not.toContain("data-pagefind-body");
    expect(aboutHtml).not.toContain("data-pagefind-body");

    expect(postDetailHtml).toContain("data-pagefind-body");
    expect(postDetailHtml).toMatch(/data-pagefind-meta="[^"]*type:文章/);
    expect(postDetailHtml).toMatch(/<header\b[^>]*data-pagefind-ignore/);
    expect(postDetailHtml).toMatch(/<footer\b[^>]*data-pagefind-ignore/);
    expect(postDetailHtml).toMatch(
      /<details\b[^>]*data-toc-mobile[^>]*data-pagefind-ignore|<details\b[^>]*data-pagefind-ignore[^>]*data-toc-mobile/,
    );

    expect(showcaseDetailHtml).toContain("data-pagefind-body");
    expect(showcaseDetailHtml).toMatch(
      /<div\b[^>]*class="code-block-header"[^>]*data-pagefind-ignore/,
    );
    expect(showcaseDetailHtml).toMatch(
      /<pre\b[^>]*class="mermaid-fallback"[^>]*data-pagefind-ignore/,
    );

    expect(memosHtml).toContain("data-pagefind-body");
    expect(memosHtml).toMatch(/data-pagefind-meta="[^"]*type:动态/);
    expect(memosHtml).toMatch(
      /aria-label="按标签筛选动态"[^>]*data-pagefind-ignore|data-pagefind-ignore[^>]*aria-label="按标签筛选动态"/,
    );
    expect(memosHtml).toMatch(
      /data-memos-pagination[^>]*data-pagefind-ignore|data-pagefind-ignore[^>]*data-memos-pagination/,
    );
  });

  it("renders accessible search trigger in header and native <dialog> modal excluded from Pagefind index", () => {
    for (const routeHtmlPath of [
      "index.html",
      "posts/editorial-paper-writing/index.html",
      "memos/index.html",
    ]) {
      const html = readDistHtml(routeHtmlPath);

      // Header search trigger with dialog linkage and shortcut hint
      expect(html).toMatch(
        /<button\b[^>]*data-search-trigger[^>]*aria-controls="site-search-dialog"|<button\b[^>]*aria-controls="site-search-dialog"[^>]*data-search-trigger/,
      );
      expect(html).toContain("⌘K");

      // Native <dialog> search modal ignored by Pagefind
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

      // Pure vanilla Astro + TS (zero UI framework runtimes)
      expect(html).not.toMatch(/react-dom|preact|svelte|vue/i);
    }

    // Modal chrome must never leak into indexed Pagefind fragments
    const fragments = readIndexedFragments();
    for (const fragment of fragments) {
      const text = normalizeSegmentedText(fragment.content);
      expect(text).not.toContain("站内全文搜索");
      expect(text).not.toContain("输入关键词检索");
    }

    // Bundled client script loads /pagefind/pagefind.js dynamically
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
