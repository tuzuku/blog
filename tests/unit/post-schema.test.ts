import { describe, expect, it } from "vitest";
import { validatePostFrontmatter } from "../../src/lib/post-schema";
import { loadSiteConfig } from "../../src/lib/site-config";

const ALLOWED_CATEGORIES = ["技术", "随笔", "读书", "生活"] as const;

const VALID_FRONTMATTER = {
  title: "用温暖纸张风搭建纯静态中文技术博客",
  slug: "astro-blog",
  status: "published",
  publishedAt: "2026-03-15",
  category: "技术",
};

describe("post frontmatter schema validation", () => {
  it("accepts valid required fields and applies expected defaults for optional fields", () => {
    const parsed = validatePostFrontmatter(
      VALID_FRONTMATTER,
      ALLOWED_CATEGORIES,
    );

    expect(parsed.title).toBe("用温暖纸张风搭建纯静态中文技术博客");
    expect(parsed.slug).toBe("astro-blog");
    expect(parsed.status).toBe("published");
    expect(parsed.publishedAt).toBeInstanceOf(Date);
    expect(parsed.publishedAt.toISOString()).toBe("2026-03-14T16:00:00.000Z");
    expect(parsed.updatedDate).toBeUndefined();
    expect(parsed.category).toBe("技术");
    expect(parsed.tags).toEqual([]);
    expect(parsed.excerpt).toBeUndefined();
    expect(parsed.readingMinutes).toBeUndefined();
    expect(parsed.cover).toBeUndefined();
    expect(parsed.comments).toBe(true);
  });

  it("accepts Date instances and all optional fields when valid", () => {
    const parsed = validatePostFrontmatter(
      {
        ...VALID_FRONTMATTER,
        publishedAt: new Date("2026-03-15T00:00:00.000Z"),
        updatedDate: "2026-03-20T10:30:00+08:00",
        tags: ["Astro", "排版"],
        status: "draft",
        excerpt: "记录纯静态博客的排版系统与内容管线设计。",
        readingMinutes: 5,
        cover: "./cover.png",
        comments: false,
      },
      ALLOWED_CATEGORIES,
    );

    expect(parsed.publishedAt.getTime()).toBe(
      Date.parse("2026-03-15T00:00:00.000Z"),
    );
    expect(parsed.updatedDate).toBeInstanceOf(Date);
    expect(parsed.updatedDate?.getTime()).toBe(
      Date.parse("2026-03-20T10:30:00+08:00"),
    );
    expect(parsed.tags).toEqual(["Astro", "排版"]);
    expect(parsed.status).toBe("draft");
    expect(parsed.excerpt).toBe("记录纯静态博客的排版系统与内容管线设计。");
    expect(parsed.readingMinutes).toBe(5);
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

  it.each(Object.keys(VALID_FRONTMATTER))(
    "reports a missing or blank %s",
    (key) => {
      for (const value of [undefined, " "]) {
        expect(() =>
          validatePostFrontmatter(
            { ...VALID_FRONTMATTER, [key]: value },
            ALLOWED_CATEGORIES,
          ),
        ).toThrow(key);
      }
    },
  );

  it.each(["a/b", "..", "file?x", "#anchor", "a b"])(
    "rejects unsafe slug %s",
    (slug) => {
      expect(() =>
        validatePostFrontmatter(
          { ...VALID_FRONTMATTER, slug },
          ALLOWED_CATEGORIES,
        ),
      ).toThrow(/slug/);
    },
  );

  it.each([0, -1, 0.5, "10", null])(
    "rejects invalid readingMinutes %s",
    (readingMinutes) => {
      expect(() =>
        validatePostFrontmatter(
          { ...VALID_FRONTMATTER, readingMinutes },
          ALLOWED_CATEGORIES,
        ),
      ).toThrow(/readingMinutes/);
    },
  );

  it("rejects invalid publishedAt and updatedDate values including impossible calendar dates", () => {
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
            { ...VALID_FRONTMATTER, publishedAt: badDate },
            ALLOWED_CATEGORIES,
          ),
        `expected publishedAt=${String(badDate)} to fail`,
      ).toThrow(/publishedAt/);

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
        publishedAt: "2026-08-03 20:21:24",
      },
      ALLOWED_CATEGORIES,
    );
    const parsedT = validatePostFrontmatter(
      {
        ...VALID_FRONTMATTER,
        publishedAt: "2026-08-03T20:21:24",
      },
      ALLOWED_CATEGORIES,
    );

    const expectedUtc = Date.parse("2026-08-03T12:21:24.000Z");
    expect(parsedSpace.publishedAt.getTime()).toBe(expectedUtc);
    expect(parsedT.publishedAt.getTime()).toBe(expectedUtc);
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
        { ...VALID_FRONTMATTER, comments: "no" },
        ALLOWED_CATEGORIES,
      ),
    ).toThrow(/comments/);
  });
});
