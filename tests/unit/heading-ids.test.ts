import { unified } from "@astrojs/markdown-remark";
import { describe, expect, it, vi } from "vitest";
import { rehypeHeadingIds } from "../../src/lib/markdown/heading-ids";

const processor = unified({
  rehypePlugins: [rehypeHeadingIds],
});
const parser = await processor.createRenderer({});

describe("heading IDs in HTML and Astro metadata", () => {
  it("numbers repeated headings from 2 and preserves formatted text", async () => {
    const { metadata, code } = await parser.render(
      "## 用**唯一键**去重\n\n## 用唯一键去重\n\n## 用唯一键去重\n\n### A *Note*\n\n## ？",
    );
    expect(metadata.headings.map((entry) => entry.slug)).toEqual([
      "用唯一键去重",
      "用唯一键去重-2",
      "用唯一键去重-3",
      "a-note",
      "section",
    ]);
    for (const { slug } of metadata.headings) {
      expect(code).toContain(`id="${slug}"`);
    }
    expect(code.match(/tabindex="-1"/g)).toHaveLength(5);
  });

  it("reserves later explicit HTML and Markdown IDs before generating anchors", async () => {
    const { metadata, code } = await parser.render(
      '## Summary\n\n<h2 id="summary">结语</h2>\n\n## 参考 {#summary-2}\n\n## Summary',
    );
    expect(metadata.headings.map(({ text, slug }) => [text, slug])).toEqual([
      ["Summary", "summary-3"],
      ["结语", "summary"],
      ["参考", "summary-2"],
      ["Summary", "summary-4"],
    ]);
    expect(code).not.toContain("{#summary-2}");
  });

  it("preserves image processing and MDX expressions alongside explicit IDs", async () => {
    const { code, metadata } = await parser.render(
      '![封面](./cover.png)\n\n<h2 id="cover">封面</h2>',
      { fileURL: new URL("test.md", import.meta.url) },
    );
    expect(metadata.localImagePaths).toContain("./cover.png");
    expect(code).toContain("__ASTRO_IMAGE_");

    const mdx = await processor.createMdxRenderer?.({}, { optimize: false });
    if (!mdx) throw new Error("Missing MDX renderer");
    const result = await mdx.process(
      '<h2 id="cover">封面</h2>\n\n## Cover\n\n![封面](./cover.png)\n\n{frontmatter.title}',
      "test.mdx",
      { title: "文章标题" },
    );
    expect(result.code).toContain('"slug": "cover"');
    expect(result.code).toContain('"slug": "cover-2"');
    expect(result.code).toContain("frontmatter.title");
    expect(result.code).toContain("__usesAstroImage");
  });

  it("rejects a second H1 in the article body", async () => {
    const stderr = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      await expect(parser.render("# 文章标题")).rejects.toThrow("Use ##");
    } finally {
      stderr.mockRestore();
    }
  });
});
