import { describe, expect, it } from "vitest";
import {
  buildCategorySummaries,
  buildTagSummaries,
  buildYearlyArchive,
  type TaxonomyPostLike,
} from "../../src/lib/taxonomy";

const SAMPLE_POSTS: TaxonomyPostLike[] = [
  {
    id: "p1",
    data: {
      pubDate: new Date("2026-08-03T12:00:00Z"),
      draft: false,
      pinned: false,
      category: "技术",
      tags: ["Astro", "工程", "Astro"],
    },
  },
  {
    id: "p2",
    data: {
      pubDate: new Date("2025-12-31T20:00:00Z"), // 2026-01-01 in Asia/Shanghai
      draft: false,
      pinned: true,
      category: "技术",
      tags: ["工程"],
    },
  },
  {
    id: "p3",
    data: {
      pubDate: new Date("2024-05-01T00:00:00Z"),
      draft: false,
      pinned: false,
      category: "随笔",
      tags: ["阅读"],
    },
  },
  {
    id: "draft-post",
    data: {
      pubDate: new Date("2026-09-01T00:00:00Z"),
      draft: true,
      pinned: false,
      category: "读书",
      tags: ["草稿标签"],
    },
  },
];

describe("taxonomy builders", () => {
  it("builds preset category summaries excluding drafts by default and keeping empty preset categories", () => {
    const summaries = buildCategorySummaries(SAMPLE_POSTS, [
      "技术",
      "随笔",
      "读书",
    ]);

    expect(summaries.map((s) => [s.name, s.count])).toEqual([
      ["技术", 2],
      ["随笔", 1],
      ["读书", 0],
    ]);
    // Pinned post comes first within category
    expect(summaries[0]?.posts.map((p) => p.id)).toEqual(["p2", "p1"]);
    expect(summaries[0]?.url).toBe("/categories/%E6%8A%80%E6%9C%AF");
  });

  it("deduplicates tags per post, sorts by count desc then zh-CN name, and excludes drafts", () => {
    const tags = buildTagSummaries(SAMPLE_POSTS);

    expect(tags.map((t) => [t.name, t.count])).toEqual([
      ["工程", 2],
      ["阅读", 1],
      ["Astro", 1],
    ]);
    expect(tags.some((t) => t.name === "草稿标签")).toBe(false);
  });

  it("groups yearly archive using Asia/Shanghai calendar year and chronological order (ignoring pinned)", () => {
    const archive = buildYearlyArchive(SAMPLE_POSTS);

    // p2 is 2025-12-31T20:00Z -> 2026-01-01 04:00+08:00 -> grouped under 2026, after p1
    expect(archive.map((g) => [g.year, g.posts.map((p) => p.id)])).toEqual([
      [2026, ["p1", "p2"]],
      [2024, ["p3"]],
    ]);
  });
});
