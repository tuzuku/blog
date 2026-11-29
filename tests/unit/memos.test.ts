import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseMemoDocument, parseMemoFrontmatter } from "../../src/lib/memos";

describe("memo schema validation", () => {
  it("accepts a valid ISO timestamp with timezone and optional tags", () => {
    const result = parseMemoFrontmatter({
      pubDate: "2026-11-28T21:15:00+08:00",
      tags: ["阅读", "日常"],
    });

    expect(result.pubDate).toBeInstanceOf(Date);
    expect(result.pubDate.toISOString()).toBe("2026-11-28T13:15:00.000Z");
    expect(result.tags).toEqual(["阅读", "日常"]);
    expect(result.draft).toBe(false);
  });

  it("accepts a Date instance and defaults omitted tags and draft", () => {
    const date = new Date("2026-11-24T11:40:00.000Z");
    const result = parseMemoFrontmatter({
      pubDate: date,
    });

    expect(result.pubDate.getTime()).toBe(date.getTime());
    expect(result.tags).toEqual([]);
    expect(result.draft).toBe(false);
  });

  it("trims tag names and allows explicit draft flag", () => {
    const result = parseMemoFrontmatter({
      pubDate: "2026-11-19 08:30",
      tags: [" 工程 ", " 工具 "],
      draft: true,
    });

    expect(result.pubDate).toBeInstanceOf(Date);
    expect(result.tags).toEqual(["工程", "工具"]);
    expect(result.draft).toBe(true);
  });

  it("rejects missing or invalid pubDate values with readable errors", () => {
    expect(() => parseMemoFrontmatter({})).toThrow(/pubDate/);

    for (const badDate of [
      "",
      "   ",
      "not-a-date",
      "2026-13-01",
      "2026-02-30",
      null,
      false,
      true,
      1234567890,
      new Date("invalid"),
    ]) {
      expect(
        () => parseMemoFrontmatter({ pubDate: badDate }),
        `expected ${String(badDate)} to be rejected`,
      ).toThrow(/pubDate/);
    }
  });

  it("rejects blank, non-string, or duplicate tags", () => {
    expect(() =>
      parseMemoFrontmatter({
        pubDate: "2026-11-28T21:15:00+08:00",
        tags: ["   "],
      }),
    ).toThrow(/tags/);

    expect(() =>
      parseMemoFrontmatter({
        pubDate: "2026-11-28T21:15:00+08:00",
        tags: ["阅读", "阅读"],
      }),
    ).toThrow(/duplicate/i);

    expect(() =>
      parseMemoFrontmatter({
        pubDate: "2026-11-28T21:15:00+08:00",
        tags: "阅读",
      }),
    ).toThrow(/tags/);
  });

  it("parses a complete standalone Markdown memo document and validates body", () => {
    const doc = parseMemoDocument(`---
pubDate: 2026-11-28T21:15:00+08:00
tags:
  - 阅读
  - 工程
---

今天重读了一篇关于静态站架构的文章，收获不少。
`);

    expect(doc.frontmatter.pubDate.toISOString()).toBe(
      "2026-11-28T13:15:00.000Z",
    );
    expect(doc.frontmatter.tags).toEqual(["阅读", "工程"]);
    expect(doc.body).toContain("静态站架构");
  });

  it("rejects a memo document with missing frontmatter or empty Markdown body", () => {
    expect(() => parseMemoDocument("没有 frontmatter 的正文内容")).toThrow(
      /frontmatter/i,
    );

    expect(() =>
      parseMemoDocument(`---
pubDate: 2026-11-28T21:15:00+08:00
---

   
`),
    ).toThrow(/body/i);
  });

  it("validates all standalone demo memo Markdown files under src/content/memos", () => {
    const memosDir = path.resolve(process.cwd(), "src/content/memos");
    const markdownFiles = readdirSync(memosDir)
      .filter((entry) => entry.endsWith(".md"))
      .sort();

    expect(markdownFiles.length).toBeGreaterThanOrEqual(3);

    for (const file of markdownFiles) {
      const raw = readFileSync(path.join(memosDir, file), "utf-8");
      const parsed = parseMemoDocument(raw);
      expect(parsed.frontmatter.pubDate).toBeInstanceOf(Date);
      expect(parsed.body.length).toBeGreaterThan(0);
    }
  });
});
