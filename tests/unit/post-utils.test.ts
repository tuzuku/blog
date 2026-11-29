import { describe, expect, it } from "vitest";
import {
  calculateReadingStats,
  extractTocHeadings,
  filterVisiblePosts,
  formatPostDate,
  getAdjacentPosts,
  getCategoryUrl,
  getPostUrl,
  getTagUrl,
  sortPosts,
} from "../../src/lib/post-utils";

interface StubPost {
  id: string;
  data: {
    pubDate: Date;
    draft: boolean;
    pinned: boolean;
  };
}

function makePost(
  id: string,
  date: string,
  opts?: { draft?: boolean; pinned?: boolean },
): StubPost {
  return {
    id,
    data: {
      pubDate: new Date(date),
      draft: opts?.draft ?? false,
      pinned: opts?.pinned ?? false,
    },
  };
}

describe("posts domain helpers", () => {
  it("hides draft posts in production builds while keeping them visible in development", () => {
    const posts = [
      makePost("published-1", "2026-03-10"),
      makePost("pinned-draft", "2026-03-20", { draft: true, pinned: true }),
      makePost("published-2", "2026-03-15"),
    ];

    expect(filterVisiblePosts(posts, true).map((p) => p.id)).toEqual([
      "published-1",
      "published-2",
    ]);
    expect(filterVisiblePosts(posts, false).map((p) => p.id)).toEqual([
      "published-1",
      "pinned-draft",
      "published-2",
    ]);
  });

  it("sorts pinned posts first and then by pubDate descending", () => {
    const posts = [
      makePost("newest-regular", "2026-04-01"),
      makePost("older-pinned", "2026-01-10", { pinned: true }),
      makePost("oldest-regular", "2025-12-01"),
      makePost("newer-pinned", "2026-02-20", { pinned: true }),
    ];

    const sorted = sortPosts(posts);
    expect(sorted.map((p) => p.id)).toEqual([
      "newer-pinned",
      "older-pinned",
      "newest-regular",
      "oldest-regular",
    ]);
    // Does not mutate caller array
    expect(posts[0]?.id).toBe("newest-regular");
  });

  it("resolves previous and next published posts along the sorted list", () => {
    const sorted = [
      makePost("first", "2026-03-20", { pinned: true }),
      makePost("second", "2026-03-18"),
      makePost("third", "2026-03-10"),
    ];

    expect(getAdjacentPosts(sorted, "first")).toEqual({
      prev: null,
      next: sorted[1],
    });
    expect(getAdjacentPosts(sorted, "second")).toEqual({
      prev: sorted[0],
      next: sorted[2],
    });
    expect(getAdjacentPosts(sorted, "third")).toEqual({
      prev: sorted[1],
      next: null,
    });
    const singlePost = makePost("only", "2026-03-20");
    expect(getAdjacentPosts([singlePost], "only")).toEqual({
      prev: null,
      next: null,
    });
  });

  it("calculates CJK-aware word count and estimated reading time while ignoring Markdown syntax", () => {
    // 600 Chinese characters -> 600 words, ceil(600 / 300) = 2 minutes
    const chineseOnly = "纸".repeat(600);
    expect(calculateReadingStats(chineseOnly)).toEqual({
      words: 600,
      minutes: 2,
    });

    // 300 Chinese characters (1 min) + 200 English words (1 min) -> 500 words, 2 minutes
    const mixed = `${"文".repeat(300)} ${Array(200).fill("astro").join(" ")}`;
    expect(calculateReadingStats(mixed)).toEqual({
      words: 500,
      minutes: 2,
    });

    // Markdown URLs, syntax markers, and HTML tags do not inflate word count
    const markdownWithNoise = `
## 标题

阅读 [官方文档](https://docs.astro.build/en/getting-started/) 了解 **Astro**。

![配图](./diagram.png)
`;
    // Chinese chars: 标题(2) + 阅读(2) + 官方文档(4) + 了解(2) + 配图(2) = 12
    // English words: Astro (1) -> total 13 words, minimum 1 min
    expect(calculateReadingStats(markdownWithNoise)).toEqual({
      words: 13,
      minutes: 1,
    });
  });

  it("formats dates consistently as YYYY-MM-DD and generates stable URLs", () => {
    expect(formatPostDate(new Date("2026-03-15T00:00:00.000Z"))).toBe(
      "2026-03-15",
    );
    expect(formatPostDate(new Date("2026-03-20T00:30:00+08:00"))).toBe(
      "2026-03-20",
    );

    expect(getPostUrl("editorial-paper-writing")).toBe(
      "/posts/editorial-paper-writing",
    );
    expect(getCategoryUrl("技术")).toBe("/categories/%E6%8A%80%E6%9C%AF");
    expect(getTagUrl("Astro")).toBe("/tags/Astro");
    expect(getTagUrl("静态博客")).toBe(
      "/tags/%E9%9D%99%E6%80%81%E5%8D%9A%E5%AE%A2",
    );
  });

  it("extracts H2 and H3 headings for the article table of contents", () => {
    const toc = extractTocHeadings([
      { depth: 1, slug: "title", text: "文章标题" },
      { depth: 2, slug: "intro", text: "引言" },
      { depth: 3, slug: "typography", text: "排版节奏" },
      { depth: 4, slug: "micro-detail", text: "微观细节" },
      { depth: 2, slug: "summary", text: "结语" },
    ]);

    expect(toc).toEqual([
      { depth: 2, slug: "intro", text: "引言" },
      { depth: 3, slug: "typography", text: "排版节奏" },
      { depth: 2, slug: "summary", text: "结语" },
    ]);
  });
});
