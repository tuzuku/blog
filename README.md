# 沿途 · by Terry

[沿途](https://tuzuku.me) 是用 Astro 构建的静态中文博客，记录软件工程、技术阅读与生活随笔。页面以柔白底、宋体正文和砖红色链接为主。点击页眉的黑猫或站名可回到首页，页脚提供搜索（⌘K 或 Ctrl+K）、主题切换和订阅入口。

| 路径 | 内容 |
| --- | --- |
| `/` | 最新文章的标题和摘要，随后按年列出其余文章 |
| `/archive/` | 包含最新一篇在内的全部已发布文章 |
| `/posts/<slug>/` | 文章正文，可用 `#章节锚点` 直接访问指定小节 |
| `/about/` | 作者简介和站点副标题 |
| `/categories/`、`/categories/<category>/` | 分类索引和分类文章 |
| `/tags/`、`/tags/<tag>/` | 标签索引和标签文章 |
| `/rss.xml`、`/sitemap-index.xml`、`/robots.txt` | 全文订阅、站点地图和爬虫规则 |

## 本地开发

使用 Node.js 22.12.0 或更高版本（CI 使用 24.x）和 pnpm 10.28.2。

```sh
pnpm install --frozen-lockfile
pnpm dev
```

默认访问 [localhost:4321](http://localhost:4321/)。要验证全文搜索，运行 `pnpm build && pnpm preview`。Pagefind 在构建时生成索引，开发服务器不会更新索引。

## 写文章

在 [src/content/posts/](./src/content/posts/) 新建 `.md` 或 `.mdx` 文件。以下示例的访问路径为 `/posts/reading-notes/`，移动文件或修改标题时保持 `slug` 不变即可保留原链接。

```markdown
---
title: 如何整理读书笔记
slug: reading-notes
category: 读书
publishedAt: "2026-04-01T09:00:00+08:00"
status: published
excerpt: 读完一本书，我会先写下自己还想追问的三个问题。
readingMinutes: 2
---

合上书以后，哪些问题还值得再读一次？

## 记录问题

先写下问题和页码。

## 回看原文

重读相关段落，再用自己的话写下答案。
```

- **必填字段**包括 `title`、`slug`、`category`、`publishedAt` 和 `status`，正文也不能为空。`slug` 由小写英文字母、数字及分隔用的短横线组成，所有文章（含草稿）之间必须唯一。`category` 必须在 [site.config.yml](./site.config.yml) 的 `categories` 中。
- **摘要和时长**都可省略。建议手写 45 至 80 字的 `excerpt`。省略时提取首段纯文本，超过 80 字优先在自然停顿处截断并加省略号。`readingMinutes` 为正整数，省略时隐藏阅读时长。
- **其他可选字段**包括 `updatedDate`、`tags` 数组、用于社交分享的本地图片 `cover` 和评论开关 `comments`。正文配图可用相对路径，如 `![示意图](./diagram.png)`。

### 发布时间

开发和构建都只展示 `status: published` 且已到发布时间的文章。草稿使用 `status: draft`。草稿和未来文章不进入文章列表、RSS、站点地图或搜索索引，直接访问返回 404。

**静态站点在发布时间到达后需要重新构建并部署。** 当前 GitHub Actions 工作流没有定时触发器。建议用引号包住日期，时间戳带上时区偏移（例如 `+08:00`）。只写 `"2026-04-01"` 按上海时间当天零点解析。未加引号的日期可能被 YAML 解析为 UTC 零点。文章按实际发布时间倒序，同一时刻按 `slug` 升序。显示日期和年份分组均使用上海时区。

### 目录和技术写作

页面模板生成唯一的一级标题。正文用 `##` 分章，`###` 细分小节。至少有两个二级标题时才显示目录，目录只列二级标题。视口宽度达到 960px 时目录在正文右侧，较窄时折叠在文章标题下方。

章节锚点按标题生成，重名依次追加 `-2`、`-3`。要让章节链接在改名后仍然可用，可在 Markdown 中写 `## 回看原文 {#review}`，或在 Markdown 和 MDX 中写 `<h2 id="review">回看原文</h2>`。显式 ID 优先。

代码围栏可标注 `java`、`ts` 等语言。长行在代码区内滚动，复制保留缩进与空行。另支持 KaTeX 数学公式、`mermaid` 图表和 `[!NOTE]`、`[!TIP]`、`[!IMPORTANT]`、`[!WARNING]`、`[!CAUTION]` 引用提示。

## 站点配置

在 [site.config.yml](./site.config.yml) 修改站名、域名、导航、分类和社交链接。`author.name` 用于页眉署名。关于页优先显示 `author.bio`，缺省时使用 `description`，下方可选显示 `subtitle`。页眉与浏览器标签共用[黑猫图标](./public/favicon.svg)。

如需启用 Giscus，在公开 GitHub 仓库开启 Discussions，安装 [Giscus GitHub App](https://github.com/apps/giscus)，再用 [Giscus 配置页](https://giscus.app/zh-CN) 获取 `repo`、`repoId`、`category`、`categoryId`。填入 `giscus` 后设置 `enabled: true`。单篇文章可用 `comments: false` 关闭评论。

## 检查与部署

```sh
pnpm lint
pnpm check
pnpm build
pnpm test
pnpm test:e2e
```

`pnpm test` 运行 Vitest 单元测试和针对 `dist/` 的构建测试。单独运行可用 `pnpm test:unit` 和 `pnpm test:build`。Playwright 测试自动启动预览服务。若本地没有可用的 Chrome，可先运行 `pnpm exec playwright install chromium`。

[GitHub Actions 工作流](./.github/workflows/deploy.yml) 在推送到 `main` 或向 `main` 提交 PR 时执行上述检查。全部通过后，`main` 发布到 Cloudflare Pages 生产环境，同仓 PR 发布到分支预览环境，外部 fork PR 仅运行检查。

首次部署时，在 Cloudflare Pages 创建 Direct Upload 项目，绑定正式域名，核对 `siteUrl` 和[默认分享图](./public/og-default.png)。在 GitHub 仓库的 **Settings → Secrets and variables → Actions** 设置以下三项。

| 类型 | 名称 | 值 |
| --- | --- | --- |
| Secret | `CLOUDFLARE_API_TOKEN` | 具有 Account → Cloudflare Pages → Edit 权限的 API Token |
| Secret | `CLOUDFLARE_ACCOUNT_ID` | Cloudflare 账户 ID |
| Variable | `CLOUDFLARE_PAGES_PROJECT` | Cloudflare Pages 项目名 |
