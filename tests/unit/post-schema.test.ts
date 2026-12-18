import { describe, expect, it } from "vitest";
import { validatePostFrontmatter } from "../../src/lib/post-schema";
import { loadSiteConfig } from "../../src/lib/site-config";

const ALLOWED_CATEGORIES = ["技术", "随笔", "读书", "生活"] as const;

const VALID_FRONTMATTER = {
  title: "用温暖纸张风搭建纯静态中文技术博客",
  description: "记录纯静态博客的排版系统与内容管线设计。",
  pubDate: "2026-03-15",
  category: "技术",
};

describe("post frontmatter schema validation", () => {
  it("accepts valid required fields and applies expected defaults for optional fields", () => {
    const parsed = validatePostFrontmatter(
      VALID_FRONTMATTER,
      ALLOWED_CATEGORIES,
    );

    expect(parsed.title).toBe("用温暖纸张风搭建纯静态中文技术博客");
    expect(parsed.description).toBe("记录纯静态博客的排版系统与内容管线设计。");
    expect(parsed.pubDate).toBeInstanceOf(Date);
    expect(parsed.pubDate.toISOString().startsWith("2026-03-15")).toBe(true);
    expect(parsed.updatedDate).toBeUndefined();
    expect(parsed.category).toBe("技术");
    expect(parsed.tags).toEqual([]);
    expect(parsed.draft).toBe(false);
    expect(parsed.pinned).toBe(false);
    expect(parsed.cover).toBeUndefined();
    expect(parsed.comments).toBe(true);
  });

  it("accepts Date instances and all optional fields when valid", () => {
    const parsed = validatePostFrontmatter(
      {
        ...VALID_FRONTMATTER,
        pubDate: new Date("2026-03-15T00:00:00.000Z"),
        updatedDate: "2026-03-20T10:30:00+08:00",
        tags: ["Astro", "排版"],
        draft: true,
        pinned: true,
        cover: "./cover.png",
        comments: false,
      },
      ALLOWED_CATEGORIES,
    );

    expect(parsed.pubDate.getTime()).toBe(
      Date.parse("2026-03-15T00:00:00.000Z"),
    );
    expect(parsed.updatedDate).toBeInstanceOf(Date);
    expect(parsed.updatedDate?.getTime()).toBe(
      Date.parse("2026-03-20T10:30:00+08:00"),
    );
    expect(parsed.tags).toEqual(["Astro", "排版"]);
    expect(parsed.draft).toBe(true);
    expect(parsed.pinned).toBe(true);
    expect(parsed.cover).toBe("./cover.png");
    expect(parsed.comments).toBe(false);
  });

  it("validates category strictly against root site.config.yml preset categories", () => {
    const siteConfig = loadSiteConfig();

    const accepted = validatePostFrontmatter(
      { ...VALID_FRONTMATTER, category: siteConfig.categories[0] },
      siteConfig.categories,
    );
    expect(accepted.category).toBe(siteConfig.categories[0]);

    expect(() =>
      validatePostFrontmatter(
        { ...VALID_FRONTMATTER, category: "未声明分类" },
        siteConfig.categories,
      ),
    ).toThrow(/category/);

    expect(() =>
      validatePostFrontmatter(
        { ...VALID_FRONTMATTER, category: "tech" },
        siteConfig.categories,
      ),
    ).toThrow(siteConfig.categories[0] ?? "");
  });

  it("rejects missing or blank required fields with readable field paths", () => {
    const { title: _title, ...withoutTitle } = VALID_FRONTMATTER;
    expect(() =>
      validatePostFrontmatter(withoutTitle, ALLOWED_CATEGORIES),
    ).toThrow(/title/);

    expect(() =>
      validatePostFrontmatter(
        { ...VALID_FRONTMATTER, title: "   " },
        ALLOWED_CATEGORIES,
      ),
    ).toThrow(/title/);

    const { description: _desc, ...withoutDescription } = VALID_FRONTMATTER;
    expect(() =>
      validatePostFrontmatter(withoutDescription, ALLOWED_CATEGORIES),
    ).toThrow(/description/);

    const { pubDate: _pubDate, ...withoutPubDate } = VALID_FRONTMATTER;
    expect(() =>
      validatePostFrontmatter(withoutPubDate, ALLOWED_CATEGORIES),
    ).toThrow(/pubDate/);

    const { category: _category, ...withoutCategory } = VALID_FRONTMATTER;
    expect(() =>
      validatePostFrontmatter(withoutCategory, ALLOWED_CATEGORIES),
    ).toThrow(/category/);
  });

  it("rejects invalid pubDate and updatedDate values including impossible calendar dates", () => {
    for (const badDate of [
      "not-a-date",
      "",
      "   ",
      "2026-02-30",
      "2026-13-01",
      "2026-00-15",
      null,
      false,
      true,
      12345,
      new Date("invalid"),
    ]) {
      expect(
        () =>
          validatePostFrontmatter(
            { ...VALID_FRONTMATTER, pubDate: badDate },
            ALLOWED_CATEGORIES,
          ),
        `expected pubDate=${String(badDate)} to fail`,
      ).toThrow(/pubDate/);

      expect(
        () =>
          validatePostFrontmatter(
            { ...VALID_FRONTMATTER, updatedDate: badDate },
            ALLOWED_CATEGORIES,
          ),
        `expected updatedDate=${String(badDate)} to fail`,
      ).toThrow(/updatedDate/);
    }
  });

  it("parses timezone-less ISO datetimes consistently as +08:00 regardless of host timezone", () => {
    const parsedSpace = validatePostFrontmatter(
      {
        ...VALID_FRONTMATTER,
        pubDate: "2026-08-03 20:21:24",
      },
      ALLOWED_CATEGORIES,
    );
    const parsedT = validatePostFrontmatter(
      {
        ...VALID_FRONTMATTER,
        pubDate: "2026-08-03T20:21:24",
      },
      ALLOWED_CATEGORIES,
    );

    const expectedUtc = Date.parse("2026-08-03T12:21:24.000Z");
    expect(parsedSpace.pubDate.getTime()).toBe(expectedUtc);
    expect(parsedT.pubDate.getTime()).toBe(expectedUtc);
  });

  it("rejects blank tags and invalid boolean flags", () => {
    expect(() =>
      validatePostFrontmatter(
        { ...VALID_FRONTMATTER, tags: ["Astro", "   "] },
        ALLOWED_CATEGORIES,
      ),
    ).toThrow(/tags/);

    expect(() =>
      validatePostFrontmatter(
        { ...VALID_FRONTMATTER, draft: "true" },
        ALLOWED_CATEGORIES,
      ),
    ).toThrow(/draft/);

    expect(() =>
      validatePostFrontmatter(
        { ...VALID_FRONTMATTER, pinned: 1 },
        ALLOWED_CATEGORIES,
      ),
    ).toThrow(/pinned/);

    expect(() =>
      validatePostFrontmatter(
        { ...VALID_FRONTMATTER, comments: "no" },
        ALLOWED_CATEGORIES,
      ),
    ).toThrow(/comments/);
  });
});
