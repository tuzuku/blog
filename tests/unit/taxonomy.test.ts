import { describe, expect, it } from "vitest";
import {
  buildCategorySummaries,
  buildTagSummaries,
  buildYearlyArchive,
} from "../../src/lib/taxonomy";

interface StubTaxonomyPost {
  id: string;
  data: {
    pubDate: Date;
    draft: boolean;
    pinned: boolean;
    category: string;
    tags: string[];
  };
}

function makePost(
  id: string,
  date: string,
  category: string,
  opts?: { tags?: string[]; draft?: boolean; pinned?: boolean },
): StubTaxonomyPost {
  return {
    id,
    data: {
      pubDate: new Date(date),
      draft: opts?.draft ?? false,
      pinned: opts?.pinned ?? false,
      category,
      tags: opts?.tags ?? [],
    },
  };
}

describe("taxonomy aggregation helpers", () => {
  it("builds category summaries in preset config order, sorts posts pinned-first then newest-first, and excludes drafts by default", () => {
    const presetCategories = ["技术", "随笔", "读书", "生活"] as const;
    const posts = [
      makePost("tech-regular-new", "2026-04-10", "技术"),
      makePost("tech-pinned-old", "2025-11-05", "技术", { pinned: true }),
      makePost("tech-regular-old", "2026-01-20", "技术"),
      makePost("essay-draft", "2026-04-12", "随笔", {
        draft: true,
        pinned: true,
      }),
      makePost("reading-note", "2026-02-14", "读书"),
    ];

    const summaries = buildCategorySummaries(posts, presetCategories);

    expect(summaries.map((c) => c.name)).toEqual([
      "技术",
      "随笔",
      "读书",
      "生活",
    ]);
    expect(summaries.map((c) => c.url)).toEqual([
      "/categories/%E6%8A%80%E6%9C%AF",
      "/categories/%E9%9A%8F%E7%AC%94",
      "/categories/%E8%AF%BB%E4%B9%A6",
      "/categories/%E7%94%9F%E6%B4%BB",
    ]);
    expect(summaries.map((c) => c.count)).toEqual([3, 0, 1, 0]);
    expect(summaries[0]?.posts.map((p) => p.id)).toEqual([
      "tech-pinned-old",
      "tech-regular-new",
      "tech-regular-old",
    ]);
    expect(summaries[1]?.posts).toEqual([]);
    expect(summaries[2]?.posts.map((p) => p.id)).toEqual(["reading-note"]);

    // In dev mode (includeDrafts: true), draft posts remain visible
    const devSummaries = buildCategorySummaries(posts, presetCategories, {
      includeDrafts: true,
    });
    expect(devSummaries[1]?.count).toBe(1);
    expect(devSummaries[1]?.posts.map((p) => p.id)).toEqual(["essay-draft"]);
  });

  it("aggregates tags across categories, sorts by count desc then name asc, and omits draft-only tags by default", () => {
    const posts = [
      makePost("tech-astro", "2026-03-15", "技术", {
        tags: ["Astro", "排版"],
        pinned: true,
      }),
      makePost("essay-typography", "2026-04-02", "随笔", {
        tags: ["排版", "设计"],
      }),
      makePost("reading-design", "2026-02-01", "读书", {
        tags: ["排版", "阅读"],
      }),
      makePost("draft-only", "2026-04-20", "随笔", {
        tags: ["草稿", "Astro"],
        draft: true,
      }),
    ];

    const tags = buildTagSummaries(posts);

    expect(tags.map((t) => ({ name: t.name, count: t.count }))).toEqual([
      { name: "排版", count: 3 },
      { name: "设计", count: 1 },
      { name: "阅读", count: 1 },
      { name: "Astro", count: 1 },
    ]);

    // Chinese tag URLs match percent-encoded /tags/<tag>
    expect(tags[0]?.url).toBe("/tags/%E6%8E%92%E7%89%88");
    expect(tags[3]?.url).toBe("/tags/Astro");

    // Cross-category posts under "排版": pinned first, then pubDate descending
    expect(tags[0]?.posts.map((p) => p.id)).toEqual([
      "tech-astro",
      "essay-typography",
      "reading-design",
    ]);

    // Draft-only tag "草稿" is absent and draft post doesn't inflate "Astro" count
    expect(tags.find((t) => t.name === "草稿")).toBeUndefined();

    // Dev mode includes draft tags & counts
    const devTags = buildTagSummaries(posts, { includeDrafts: true });
    expect(devTags.find((t) => t.name === "草稿")?.count).toBe(1);
    expect(devTags.find((t) => t.name === "Astro")?.count).toBe(2);
  });

  it("groups posts reverse-chronologically by Asia/Shanghai year, preserves date order within each year, and excludes drafts", () => {
    const posts = [
      makePost("2025-nov", "2025-11-10T00:00:00Z", "随笔"),
      makePost("2026-jan-pinned", "2026-01-15T00:00:00Z", "技术", {
        pinned: true,
      }),
      makePost("2026-aug-regular", "2026-08-20T00:00:00Z", "技术"),
      // 2025-12-31T18:00:00Z is 2026-01-01 02:00:00+08:00 -> belongs to 2026
      makePost("2026-new-year-shanghai", "2025-12-31T18:00:00Z", "生活"),
      makePost("2024-draft-only", "2024-06-01T00:00:00Z", "读书", {
        draft: true,
      }),
      makePost("2026-draft", "2026-09-01T00:00:00Z", "随笔", { draft: true }),
    ];

    const groups = buildYearlyArchive(posts);

    expect(groups.map((g) => ({ year: g.year, count: g.count }))).toEqual([
      { year: 2026, count: 3 },
      { year: 2025, count: 1 },
    ]);

    // Within 2026, strict chronological descending order (August before January pinned before Jan 1)
    expect(groups[0]?.posts.map((p) => p.id)).toEqual([
      "2026-aug-regular",
      "2026-jan-pinned",
      "2026-new-year-shanghai",
    ]);
    expect(groups[1]?.posts.map((p) => p.id)).toEqual(["2025-nov"]);

    // Dev mode includes draft posts and draft-only years
    const devGroups = buildYearlyArchive(posts, { includeDrafts: true });
    expect(devGroups.map((g) => ({ year: g.year, count: g.count }))).toEqual([
      { year: 2026, count: 4 },
      { year: 2025, count: 1 },
      { year: 2024, count: 1 },
    ]);
  });
});
