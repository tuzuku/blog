import { execFileSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
} from "node:fs";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

describe("isolated content fixtures", () => {
  let project: string;

  beforeAll(() => {
    // Use ancestor dependencies without installing or touching the real content.
    project = mkdtempSync(path.resolve("node_modules/.blog-fixtures-"));
    for (const file of [
      "astro.config.ts",
      "package.json",
      "public",
      "site.config.yml",
      "src",
      "tsconfig.json",
    ]) {
      cpSync(file, path.join(project, file), {
        recursive: true,
        filter: (source) => source !== path.join("src", "content", "posts"),
      });
    }
    cpSync("tests/fixtures/posts", path.join(project, "src/content/posts"), {
      recursive: true,
    });
    cpSync(
      "public/og-default.png",
      path.join(project, "src/content/posts/cover.png"),
    );
    // A static build must exclude drafts even when given a development mode.
    execFileSync(
      path.resolve("node_modules/.bin/astro"),
      ["build", "--mode", "development"],
      {
        cwd: project,
        env: {
          ...process.env,
          ASTRO_TELEMETRY_DISABLED: "1",
        },
        timeout: 30_000,
      },
    );
    execFileSync(
      path.resolve("node_modules/.bin/pagefind"),
      ["--site", "dist"],
      {
        cwd: project,
        timeout: 30_000,
      },
    );
  }, 65_000);

  afterAll(() => {
    if (project) rmSync(project, { recursive: true, force: true });
  });

  const read = (file: string) =>
    readFileSync(path.join(project, "dist", file), "utf8");
  const readPost = (id: string) => read(`posts/${id}/index.html`);

  it("renders a standalone Callout and distinguishes it from a plain quotation", () => {
    const callout = readPost("callout");
    expect(callout).toMatch(/<aside[^>]*data-callout="tip"/);
    expect(callout).toContain("写作提示");
    expect(callout).toContain("这段只出现在提示框里。");
    expect(callout).not.toContain("<blockquote");

    const mixed = readPost("quotes");
    expect(mixed).toMatch(/<blockquote>[\s\S]*?<aside[^>]*data-callout="note"/);
    expect(mixed).not.toContain('data-callout="warning"');
  });

  it.each([
    ["math", 1],
    ["math-mdx", 3],
  ])(
    "includes one KaTeX stylesheet with the rendered formulas in %s",
    (id, formulaCount) => {
      const html = readPost(id);
      expect(html.match(/class="katex"/g)).toHaveLength(formulaCount);
      const katexStyles = [...html.matchAll(/<style\b[^>]*>(.*?)<\/style>/gs)]
        .map((match) => match[1] ?? "")
        .filter((style) => style.includes("KaTeX_Main"));
      expect(katexStyles).toHaveLength(1);
      const mainFont = katexStyles[0]?.match(
        /url\(["']?(\/_astro\/KaTeX_Main[^)'"]+\.woff2)/,
      )?.[1];
      expect(mainFont).toBeDefined();
      expect(
        readFileSync(path.join(project, "dist", mainFont ?? "")).byteLength,
      ).toBeGreaterThan(0);
    },
  );

  it("omits KaTeX CSS when dollar signs only appear in code", () => {
    const html = readPost("quotes");
    expect(html).not.toContain('class="katex"');
    expect(html).not.toContain("KaTeX_Main");
  });

  it("includes readable TeX in RSS and uses the article cover in its share metadata", () => {
    const rss = read("rss.xml");
    expect(rss).toMatch(/<code>a\+b<\/code>|&lt;code&gt;a\+b&lt;\/code&gt;/);
    const share = readPost("math-mdx").match(
      /<meta property="og:image" content="https?:\/\/[^/]+(\/_astro\/[^"]+\.png)"/,
    );
    expect(share?.[1]).toBeDefined();
    expect(existsSync(path.join(project, "dist", share?.[1] ?? ""))).toBe(true);
  });

  it("keeps pinned posts first in lists and chronological order in archives, RSS and post navigation", () => {
    const postLinks = (html: string) =>
      Array.from(
        new Set(
          [...html.matchAll(/<a\b[^>]*href="\/posts\/([^"]+)"/g)].map(
            ([, id]) => id,
          ),
        ),
      );

    const pinned = [
      "callout",
      "order-alpha",
      "order-beta",
      "quotes",
      "math-mdx",
      "math",
    ];
    const chronological = [
      "order-alpha",
      "order-beta",
      "quotes",
      "math-mdx",
      "math",
      "callout",
    ];
    expect(postLinks(read("index.html"))).toEqual(pinned);
    expect(postLinks(read("categories/技术/index.html"))).toEqual(pinned);
    expect(postLinks(read("tags/样本/index.html"))).toEqual([
      "callout",
      "order-alpha",
      "order-beta",
    ]);
    const archive = read("archive/index.html");
    expect(postLinks(archive)).toEqual(chronological);
    expect(postLinks(archive.split('id="archive-year-2025"')[0] ?? "")).toEqual(
      ["order-alpha", "order-beta"],
    );
    const rss = read("rss.xml");
    expect(
      [
        ...rss.matchAll(/<link>https:\/\/tuzuku.me\/posts\/([^<]+)<\/link>/g),
      ].map(([, id]) => id),
    ).toEqual(chronological);
    const post = readPost("order-beta");
    expect(post).toMatch(/href="\/posts\/order-alpha" rel="prev"/);
    expect(post).toMatch(/href="\/posts\/quotes" rel="next"/);
  });

  it("excludes drafts from all production outputs while keeping empty categories", () => {
    expect(
      existsSync(path.join(project, "dist/posts/unpublished-fixture")),
    ).toBe(false);
    const combined = [
      "index.html",
      "archive/index.html",
      "categories/index.html",
      "tags/index.html",
      "categories/读书/index.html",
      "posts/order-alpha/index.html",
      "rss.xml",
      "sitemap-0.xml",
    ]
      .map(read)
      .join("\n");
    expect(combined).not.toMatch(
      /unpublished-fixture|未发布的测试草稿|草稿标签/,
    );
    expect(read("categories/读书/index.html")).toContain("暂无文章");

    const directory = path.join(project, "dist/pagefind/fragment");
    const indexed = readdirSync(directory)
      .filter((file) => file.endsWith(".pf_fragment"))
      .map((file) =>
        gunzipSync(readFileSync(path.join(directory, file))).toString("utf8"),
      );
    expect(indexed).toHaveLength(6);
    expect(indexed.join("\n")).toContain("/posts/order-alpha");
    expect(indexed.join("\n")).not.toContain("/posts/unpublished-fixture");
  });
});
