import { describe, expect, it } from "vitest";
import {
  extractTocHeadings,
  formatPostDate,
  getAdjacentPosts,
  getPostExcerpt,
  getPostUrl,
  prepareVisiblePosts,
} from "../../src/lib/post-utils";

const now = new Date("2026-12-31T16:00:00.000Z");

function post(slug: string, publishedAt = now, status = "published") {
  return {
    id: `${slug}.md`,
    body: "正文",
    data: { slug, publishedAt, status },
  };
}

describe("post utilities", () => {
  it("lists only published articles, newest first, with stable slugs at equal timestamps", () => {
    const posts = [
      post("future", new Date(now.getTime() + 1)),
      post("draft", now, "draft"),
      post("older", new Date(now.getTime() - 1)),
      post("beta"),
      { ...post("alpha"), id: "renamed.mdx" },
    ];
    const published = prepareVisiblePosts(posts, now);
    expect(published.map((p) => getPostUrl(p.id))).toEqual([
      "/posts/alpha/",
      "/posts/beta/",
      "/posts/older/",
    ]);
  });

  it("reports duplicate slugs and empty article bodies including unpublished files", () => {
    const source = post("alpha");
    expect(() =>
      prepareVisiblePosts([
        source,
        { ...post("alpha", now, "draft"), id: "copy.mdx" },
      ]),
    ).toThrow(/Duplicate slug "alpha".*copy.mdx.*alpha.md/);
    expect(() => prepareVisiblePosts([{ ...source, body: "  \n" }])).toThrow(
      /body.*alpha.md/,
    );
  });

  it("preserves authored excerpts and otherwise uses the first paragraph as plain text", () => {
    const body =
      "## 章节\n\n```js\nconsole.log(42);\n```\n\n**沿途** [博客](/about/) 的 `code` <em>示例</em>。\n\n下一段。";
    expect(getPostExcerpt({ data: {}, body })).toBe("沿途 博客 的 code 示例。");
    const excerpt = "手写摘要".repeat(30);
    expect(getPostExcerpt({ data: { excerpt }, body })).toBe(excerpt);
  });

  it("truncates a long excerpt at a pause without splitting supplementary characters", () => {
    const phrase = "沿途".repeat(34);
    expect(getPostExcerpt({ data: {}, body: `${phrase}，${phrase}。` })).toBe(
      `${phrase}…`,
    );
    expect(getPostExcerpt({ data: {}, body: "🚲".repeat(81) })).toBe(
      `${"🚲".repeat(80)}…`,
    );
    expect(getPostExcerpt({ data: {}, body: "骑".repeat(80) })).toBe(
      "骑".repeat(80),
    );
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

  it("formats dates in Asia/Shanghai", () => {
    expect(formatPostDate(now)).toBe("2027.01.01");
    expect(formatPostDate(new Date("2026-08-03T16:30:00.000Z"))).toBe(
      "2026.08.04",
    );
  });

  it("requires at least two H2 headings to build a table of contents", () => {
    const headings = [
      { depth: 1, slug: "h1", text: "Title" },
      { depth: 2, slug: "h2", text: "Section" },
      { depth: 3, slug: "h3", text: "Subsection" },
      { depth: 4, slug: "h4", text: "Deep" },
    ];
    expect(extractTocHeadings([])).toEqual([]);
    expect(extractTocHeadings(headings)).toEqual([]);
    const toc = extractTocHeadings([
      ...headings,
      { depth: 2, slug: "end", text: "End" },
    ]);
    expect(toc.map((h) => h.slug)).toEqual(["h2", "end"]);
  });
});
