import { describe, expect, it } from "vitest";
import {
  calculateReadingStats,
  compareByPubDateDesc,
  extractTocHeadings,
  filterVisiblePosts,
  formatPostDate,
  getAdjacentPosts,
  hasMathContent,
  sortPosts,
} from "../../src/lib/post-utils";

describe("post utilities", () => {
  it("filters drafts in production and keeps them in development", () => {
    const posts = [
      {
        id: "a",
        data: { pubDate: new Date("2026-01-01"), draft: false, pinned: false },
      },
      {
        id: "b",
        data: { pubDate: new Date("2026-01-02"), draft: true, pinned: false },
      },
    ];

    expect(filterVisiblePosts(posts, true).map((p) => p.id)).toEqual(["a"]);
    expect(filterVisiblePosts(posts, false).map((p) => p.id)).toEqual([
      "a",
      "b",
    ]);
  });

  it("sorts pinned posts first while compareByPubDateDesc stays purely chronological", () => {
    const posts = [
      {
        id: "old-pinned",
        data: { pubDate: new Date("2022-01-01"), draft: false, pinned: true },
      },
      {
        id: "newest",
        data: { pubDate: new Date("2026-06-01"), draft: false, pinned: false },
      },
      {
        id: "middle",
        data: { pubDate: new Date("2024-06-01"), draft: false, pinned: false },
      },
    ];

    expect(sortPosts(posts).map((p) => p.id)).toEqual([
      "old-pinned",
      "newest",
      "middle",
    ]);
    expect([...posts].sort(compareByPubDateDesc).map((p) => p.id)).toEqual([
      "newest",
      "middle",
      "old-pinned",
    ]);
  });

  it("computes adjacent prev/next posts accurately", () => {
    const ordered = [{ id: "a" }, { id: "b" }, { id: "c" }];
    expect(getAdjacentPosts(ordered, "a")).toEqual({
      prev: null,
      next: { id: "b" },
    });
    expect(getAdjacentPosts(ordered, "b")).toEqual({
      prev: { id: "a" },
      next: { id: "c" },
    });
    expect(getAdjacentPosts(ordered, "c")).toEqual({
      prev: { id: "b" },
      next: null,
    });
    expect(getAdjacentPosts(ordered, "missing")).toEqual({
      prev: null,
      next: null,
    });
  });

  it("calculates mixed CJK + Latin reading stats and formats dates in Asia/Shanghai", () => {
    const stats = calculateReadingStats(
      "---\ntitle: test\n---\n你好世界 hello world",
    );
    expect(stats.words).toBe(6);
    expect(stats.minutes).toBe(1);

    expect(formatPostDate(new Date("2026-08-03T16:30:00.000Z"))).toBe(
      "2026-08-04",
    );
  });

  it("extracts only depth 2 and 3 headings for TOC", () => {
    const toc = extractTocHeadings([
      { depth: 1, slug: "h1", text: "Title" },
      { depth: 2, slug: "h2", text: "Section" },
      { depth: 3, slug: "h3", text: "Subsection" },
      { depth: 4, slug: "h4", text: "Deep" },
    ]);
    expect(toc.map((h) => h.slug)).toEqual(["h2", "h3"]);
  });

  it("detects math content accurately without false positives on currency or code blocks", () => {
    expect(hasMathContent("行内公式 $e^{i\\pi} + 1 = 0$ 很优雅")).toBe(true);
    expect(hasMathContent("块级公式：\n$$\nE = mc^2\n$$")).toBe(true);
    expect(hasMathContent("```math\nx^2 + y^2 = z^2\n```")).toBe(true);

    expect(hasMathContent("售价 $100 或 \\$200 美元")).toBe(false);
    expect(hasMathContent("行内代码 `$x + y$` 不算公式")).toBe(false);
    expect(hasMathContent("```bash\necho $HOME $PATH\n```")).toBe(false);
    expect(hasMathContent("普通中文段落，没有任何公式。")).toBe(false);
  });
});
