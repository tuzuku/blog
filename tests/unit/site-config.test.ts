import { describe, expect, it } from "vitest";
import { loadSiteConfig, parseSiteConfig } from "../../src/lib/site-config";

const VALID_YAML = `
title: 测试博客
subtitle: 纸间笔记与技术思考
description: 一个纯静态中文个人博客
siteUrl: https://example.com
author:
  name: tuzuku
  bio: 记录工程实践、阅读笔记与日常想法。
nav:
  - label: 首页
    href: /
  - label: 归档
    href: /archive
categories:
  - 技术
  - 随笔
  - 读书
  - 生活
socials:
  - label: GitHub
    href: https://github.com/tuzuku
    icon: github
  - label: Email
    href: mailto:hello@example.com
    icon: email
pagination:
  homePostsCount: 10
defaultOgImage: /og-default.svg
giscus:
  enabled: false
  repo: ""
  repoId: ""
  category: ""
  categoryId: ""
`;

describe("site.config.yml schema validation", () => {
  it("parses a valid YAML configuration and applies sensible defaults", () => {
    const config = parseSiteConfig(VALID_YAML);

    expect(config.title).toBe("测试博客");
    expect(config.subtitle).toBe("纸间笔记与技术思考");
    expect(config.description).toBe("一个纯静态中文个人博客");
    expect(config.siteUrl).toBe("https://example.com");
    expect(config.lang).toBe("zh-CN");
    expect(config.author).toEqual({
      name: "tuzuku",
      bio: "记录工程实践、阅读笔记与日常想法。",
    });
    expect(config.nav).toHaveLength(2);
    expect(config.nav.map((item) => item.href)).toEqual(["/", "/archive"]);
    expect(config.categories).toEqual(["技术", "随笔", "读书", "生活"]);
    expect(config.pagination).toEqual({
      homePostsCount: 10,
    });
    expect(config.defaultOgImage).toBe("/og-default.svg");
    expect(config.giscus.enabled).toBe(false);
    expect(config.giscus.mapping).toBe("pathname");
    expect(config.giscus.lang).toBe("zh-CN");
  });

  it("loads and validates the repository root site.config.yml", () => {
    const config = loadSiteConfig();

    expect(config.lang).toBe("zh-CN");
    expect(config.author.name.length).toBeGreaterThan(0);
    expect(config.categories).toEqual(["技术", "随笔", "读书", "生活"]);
    expect(
      config.nav.map((item) => ({ label: item.label, href: item.href })),
    ).toEqual([
      { label: "首页", href: "/" },
      { label: "归档", href: "/archive" },
    ]);
    expect(config.siteUrl).toMatch(/^https?:\/\//);
    expect(config.pagination.homePostsCount).toBe(10);
    expect(config.giscus.enabled).toBe(false);
    expect(config.giscus.repo).toBe("");
    expect(config.giscus.repoId).toBe("");
    expect(config.giscus.category).toBe("");
    expect(config.giscus.categoryId).toBe("");
  });

  it("rejects missing or blank author.name with readable field path", () => {
    const withoutAuthorName = VALID_YAML.replace("  name: tuzuku\n", "");
    expect(() => parseSiteConfig(withoutAuthorName)).toThrow(/author\.name/);

    const blankAuthorName = VALID_YAML.replace(
      "  name: tuzuku\n",
      '  name: "   "\n',
    );
    expect(() => parseSiteConfig(blankAuthorName)).toThrow(/author\.name/);
  });

  it("accepts omitted author.bio, optional author.location, and safe author.avatar paths while rejecting unsafe avatar URLs", () => {
    const withoutBio = VALID_YAML.replace(
      "  bio: 记录工程实践、阅读笔记与日常想法。\n",
      "",
    );
    expect(parseSiteConfig(withoutBio).author.bio).toBeUndefined();

    const withOptionalAuthorFields = VALID_YAML.replace(
      "  bio: 记录工程实践、阅读笔记与日常想法。\n",
      "  bio: 记录工程实践、阅读笔记与日常想法。\n  avatar: /avatar.png\n  location: 上海\n",
    );
    const config = parseSiteConfig(withOptionalAuthorFields);
    expect(config.author.avatar).toBe("/avatar.png");
    expect(config.author.location).toBe("上海");

    const unsafeAvatar = VALID_YAML.replace(
      "  bio: 记录工程实践、阅读笔记与日常想法。\n",
      "  bio: 记录工程实践、阅读笔记与日常想法。\n  avatar: javascript:alert(1)\n",
    );
    expect(() => parseSiteConfig(unsafeAvatar)).toThrow(/author\.avatar/);
  });

  it("rejects missing required top-level fields with readable field paths", () => {
    const missingTitle = VALID_YAML.replace("title: 测试博客\n", "");
    expect(() => parseSiteConfig(missingTitle)).toThrow(/title/);

    const missingSubtitle = VALID_YAML.replace(
      "subtitle: 纸间笔记与技术思考\n",
      "",
    );
    expect(() => parseSiteConfig(missingSubtitle)).toThrow(/subtitle/);

    const missingDescription = VALID_YAML.replace(
      "description: 一个纯静态中文个人博客\n",
      "",
    );
    expect(() => parseSiteConfig(missingDescription)).toThrow(/description/);

    const missingDefaultOg = VALID_YAML.replace(
      "defaultOgImage: /og-default.svg\n",
      "",
    );
    expect(() => parseSiteConfig(missingDefaultOg)).toThrow(/defaultOgImage/);
  });

  it("rejects invalid siteUrl formats and non-http(s) protocols", () => {
    for (const badUrl of [
      "not-a-url",
      "ftp://example.com",
      "javascript:alert(1)",
      '""',
    ]) {
      const yaml = VALID_YAML.replace(
        "siteUrl: https://example.com",
        `siteUrl: ${badUrl}`,
      );
      expect(() => parseSiteConfig(yaml), `expected ${badUrl} to fail`).toThrow(
        /siteUrl/,
      );
    }
  });

  it("rejects non-positive or non-integer pagination values", () => {
    const zeroHomePosts = VALID_YAML.replace(
      "homePostsCount: 10",
      "homePostsCount: 0",
    );
    expect(() => parseSiteConfig(zeroHomePosts)).toThrow(
      /pagination\.homePostsCount/,
    );

    const decimalHomePosts = VALID_YAML.replace(
      "homePostsCount: 10",
      "homePostsCount: 2.5",
    );
    expect(() => parseSiteConfig(decimalHomePosts)).toThrow(
      /pagination\.homePostsCount/,
    );

    const stringHomePosts = VALID_YAML.replace(
      "homePostsCount: 10",
      'homePostsCount: "10"',
    );
    expect(() => parseSiteConfig(stringHomePosts)).toThrow(
      /pagination\.homePostsCount/,
    );
  });

  it("rejects empty, blank, or duplicate categories", () => {
    const emptyCategories = VALID_YAML.replace(
      "categories:\n  - 技术\n  - 随笔\n  - 读书\n  - 生活",
      "categories: []",
    );
    expect(() => parseSiteConfig(emptyCategories)).toThrow(/categories/);

    const blankCategory = VALID_YAML.replace("  - 随笔", '  - "   "');
    expect(() => parseSiteConfig(blankCategory)).toThrow(/categories/);

    const duplicateCategories = VALID_YAML.replace("  - 随笔", "  - 技术");
    expect(() => parseSiteConfig(duplicateCategories)).toThrow(/duplicate/i);
  });

  it("rejects empty nav or unsafe nav/social hrefs", () => {
    const emptyNav = VALID_YAML.replace(
      /nav:\n(?: {2}- label: .+\n {4}href: .+\n)+/,
      "nav: []\n",
    );
    expect(() => parseSiteConfig(emptyNav)).toThrow(/nav/);

    const unsafeNav = VALID_YAML.replace(
      "href: /archive",
      "href: javascript:alert(1)",
    );
    expect(() => parseSiteConfig(unsafeNav)).toThrow(/nav/);

    const protocolRelativeNav = VALID_YAML.replace(
      "href: /archive",
      "href: //evil.example.com",
    );
    expect(() => parseSiteConfig(protocolRelativeNav)).toThrow(/nav/);

    const unsafeSocial = VALID_YAML.replace(
      "href: https://github.com/tuzuku",
      "href: javascript:void(0)",
    );
    expect(() => parseSiteConfig(unsafeSocial)).toThrow(/socials/);
  });

  it("rejects malformed YAML syntax and missing config files", () => {
    expect(() => parseSiteConfig("title: [unclosed")).toThrow(/YAML syntax/i);
    expect(() => parseSiteConfig("")).toThrow(/Invalid site\.config\.yml/);
    expect(() => loadSiteConfig("/nonexistent/path/site.config.yml")).toThrow(
      /not found/i,
    );
  });
});
