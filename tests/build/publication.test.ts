import {
  cpSync,
  existsSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { buildFixtureSite, extractMain } from "./helpers";

function postSlugs(html: string) {
  return [...html.matchAll(/href="\/posts\/([^"]+)\/"/g)].map(
    (match) => match[1],
  );
}

describe("publication and reading fixtures", () => {
  let project: string;
  const dist = (file: string) => path.join(project, "dist", file);
  const read = (file: string) => readFileSync(dist(file), "utf8");
  const main = (route = "") => extractMain(read(`${route}index.html`));

  afterEach(() => {
    if (project) rmSync(project, { recursive: true, force: true });
  });

  it("renders the empty state when all articles are drafts or scheduled", () => {
    project = buildFixtureSite((dir) => {
      cpSync(
        "tests/fixtures/posts/unpublished-fixture.md",
        path.join(dir, "draft.md"),
      );
      writeFileSync(
        path.join(dir, "future.md"),
        `---
title: 未来的文章
slug: scheduled-article
category: 随笔
publishedAt: "2999-01-01T00:00:00+08:00"
status: published
---

这篇文章还未到发布时间。
`,
      );
    });
    expect(main()).toMatch(/<h1[^>]*>沿途<\/h1>/);
    expect(main()).toContain("还没有文章");
    expect(main()).not.toContain("year-index");
    expect(main("archive/")).toContain("还没有文章");
    for (const slug of ["unpublished-fixture", "scheduled-article"]) {
      expect(existsSync(dist(`posts/${slug}`))).toBe(false);
      for (const file of [
        "index.html",
        "archive/index.html",
        "sitemap-0.xml",
        "rss.xml",
      ]) {
        expect(read(file)).not.toContain(slug);
      }
    }
  }, 35_000);

  it("renders the sole article without an index and links all thirty repeated headings", () => {
    project = buildFixtureSite((dir) => {
      writeFileSync(
        path.join(dir, "different-filename.md"),
        `---
title: 长篇文章
slug: long-read
category: 技术
publishedAt: "2020-01-01T00:00:00+08:00"
status: published
---

这是**一篇**包含 [三十节](/) 的文章。

${"## 章节\n\n正文。\n\n".repeat(29)}
## 章节 {#anchor}
`,
      );
    });
    expect(main()).toContain("这是一篇包含 三十节 的文章。");
    expect(main()).not.toContain("year-index");
    expect(postSlugs(main())).toEqual(["long-read", "long-read"]);
    const article = main("posts/long-read/");
    expect(article).toContain("30 节");
    expect(article).not.toContain("分钟阅读");
    const ids = [...article.matchAll(/<h2\b[^>]*id="([^"]+)"/g)].map(
      (match) => match[1],
    );
    expect(ids).toEqual([
      "章节",
      ...Array.from({ length: 28 }, (_, index) => `章节-${index + 2}`),
      "anchor",
    ]);
    for (const id of ids)
      expect(article).toContain(`href="#${encodeURIComponent(id)}"`);
  }, 35_000);

  it("matches the seven-post design sample and four-section article", () => {
    project = buildFixtureSite((dir) => {
      cpSync("tests/fixtures/yantu", dir, { recursive: true });
    });
    const [latest, ...earlier] = [
      "guanyang-to-shuiche",
      "message-idempotency",
      "alyosha",
      "less-code",
      "writing",
      "slow-query",
      "ride",
    ];
    const home = main();
    expect(home).toContain("从灌阳骑到水车");
    expect(home).toContain("读下去 →");
    expect(postSlugs(home)).toEqual([latest, latest, ...earlier]);
    const archive = main("archive/");
    expect(postSlugs(archive)).toEqual([latest, ...earlier]);
    for (const [html, count] of [
      [home, 4],
      [archive, 5],
    ] as const) {
      const groups = [
        ...html.matchAll(
          /<section\b[^>]*aria-labelledby="archive-year-(\d+)"[^>]*>(.*?)<\/section>/gs,
        ),
      ];
      expect(
        groups.map(([section, year]) => [year, postSlugs(section).length]),
      ).toEqual([
        ["2026", count],
        ["2025", 2],
      ]);
    }
    const article = main("posts/message-idempotency/");
    expect(article).toContain("6 分钟阅读");
    expect(article).toContain("4 节");
    expect(
      [...article.matchAll(/<h2\b[^>]*>(.*?)<\/h2>/g)].map(
        ([, heading]) => heading,
      ),
    ).toEqual(["用唯一键去重", "事务回滚后会怎样？", "何时确认消息", "小结"]);
    expect(main("posts/alyosha/")).not.toContain("data-toc-");
    expect(main("posts/less-code/")).not.toContain("data-toc-");
  }, 35_000);
});
