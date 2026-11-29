# tuzuku — 纯静态中文个人博客（Astro + Editorial Paper）

基于 **Astro** 从零定制的 100% 纯静态输出、零前端框架运行时简体中文个人博客，采用「温暖纸张 / 社论阅读风（Editorial Paper）」视觉体系，同时支持**结构化技术长文**与**轻量微博客时间线（Memos）**。

## 核心特性

- **纯静态与零运行时开销**：锁定 `output: "static"`，不引入 React/Vue/Svelte 等 UI 框架，交互仅由极简原生 TypeScript 实现，并接入 Astro `ClientRouter` 视图过渡。
- **单点声明式配置**：根目录 [`site.config.yml`](./site.config.yml) 集中管理站点身份、域名、导航、预设主分类、社交链接、分页条数、默认封面与 Giscus 参数，构建期通过 Zod Schema 强校验。
- **双内容形态**：
  - **长文（Posts）**：标准 Markdown / 按需 MDX、单主分类强校验、自由标签、置顶、草稿、修订日期、固定永久链接 `/posts/<slug>`、桌面端右侧粘性目录（TOC）与移动端折叠目录、阅读时长及上下篇导航。
  - **动态（Memos）**：每条独立 Markdown 文件、无标题倒序时间线 `/memos`、支持标签筛选与本地配图、首页展示最新动态预览。
- **完备的技术写作能力**：Shiki 双主题代码高亮（带语言标签与一键复制）、5 类语义化 Callout 提示框、构建期静态 KaTeX 数学公式（零外部 CDN）、按需加载并随亮/暗色自动重绘的 Mermaid 图表、同仓本地图片优化与原生 `<dialog>` 灯箱。
- **搜索、订阅与自动发布**：Pagefind 中文全文搜索（`Cmd/Ctrl + K`）、长文全文 RSS（`/rss.xml`）、自动 Sitemap、Open Graph 元数据、Giscus 评论（未配置时优雅隐藏），以及 GitHub Actions 门禁 + Cloudflare Pages 自动生产/预览部署。

---

## 本地开发与校验命令

### 环境要求

- **Node.js**：`>= 22.12.0`（推荐 `24.x`，与 GitHub Actions CI 环境保持一致）
- **pnpm**：`10.28.2`（仓库已通过 `packageManager` 声明，可使用 `corepack enable` 自动匹配）

### 常用命令

| 命令 | 说明 |
| --- | --- |
| `pnpm install` | 安装依赖（CI 中使用 `pnpm install --frozen-lockfile`） |
| `pnpm dev` | 启动本地开发服务器（默认 `http://localhost:4321`，可预览 `draft: true` 草稿） |
| `pnpm lint` | 运行 Biome 格式化与代码规范检查 |
| `pnpm format` | 使用 Biome 自动格式化代码 |
| `pnpm check` | 运行 `astro check` 执行 TypeScript 严格类型与内容 Schema 校验 |
| `pnpm build` | 执行 Astro 纯静态构建至 `dist/`，并自动运行 Pagefind 生成中文搜索索引 |
| `pnpm preview` | 启动静态产物本地预览服务（可验证 Pagefind 全文搜索与生产构建结果） |
| `pnpm test:unit` | 运行 Vitest 单元测试（站点 YAML 配置、内容 Schema、Markdown 插件、SEO/Giscus、CI 契约） |
| `pnpm test:build` | 针对 `dist/` 静态构建产物运行 Vitest 断言（需先执行 `pnpm build`） |
| `pnpm test` | 运行全部 Vitest 测试（单元测试 + 构建产物测试） |
| `pnpm test:e2e` | 启动本地预览服务并运行 Playwright 端到端浏览器测试 |

> 提示：`pnpm dev` 阶段不会重新生成 Pagefind 索引；如需在本地体验站内全文搜索，请先执行 `pnpm build && pnpm preview`。

---

## 站点配置与日常写作指南

### 1. 修改站点配置（`site.config.yml`）

所有站点级信息集中在根目录 [`site.config.yml`](./site.config.yml)，日常修改无需触碰代码；任意字段缺失或格式非法都会在 `pnpm check` / `pnpm build` 阶段立即报错。

- `title` / `subtitle` / `description`：站点名称、首页副标题与 SEO 简介。
- `siteUrl`：正式站点根地址（必须是合法的 `http://` 或 `https://` URL），统一驱动 Astro `site`、Canonical、Sitemap、RSS 与 OG 链接。
- `lang`：页面语言标记（默认 `zh-CN`，同时开启 Pagefind 中文分词）。
- `author`：`name`、`bio`，以及可选的 `avatar`、`location`。
- `nav`：顶部导航项列表（`label` 与站内/外部 `href`）。
- `categories`：预设主分类列表（不可重复），长文 Frontmatter 中的 `category` 会对照此列表强校验。
- `socials`：页首/页脚社交链接（`icon` 支持 `github`、`email`、`rss`、`x`、`mastodon`、`web`）。
- `pagination`：`homePostsCount`、`homeMemosCount`、`postsPerPage`、`memosPerPage`（均为正整数）。
- `defaultOgImage`：文章未设置自定义封面时的回退 OG 图路径（默认 `/og-default.png`，对应 `public/og-default.png`）。
- `giscus`：评论开关与仓库参数（`enabled`、`repo`、`repoId`、`category`、`categoryId`、`mapping`、`lang`）。

### 2. 撰写长文（`src/content/posts/`）

在 `src/content/posts/` 下新建 Markdown 文件（支持 `.md` 与 `.mdx`）。若文章包含本地配图，建议采用同名目录存放（如 `src/content/posts/my-article/index.md`），永久链接自动固定为 `/posts/my-article`，不受分类或发布日期变动影响。

```markdown
---
title: 文章标题
description: 简明扼要的文章摘要，将展示在文章列表、RSS 与 SEO 描述中。
pubDate: 2026-04-01
updatedDate: 2026-04-03
category: 技术
tags:
  - Astro
  - 工程实践
pinned: false
draft: false
cover: ./cover.png
comments: true
---

正文内容……

![示意图说明](./diagram.png)
```

- **草稿（`draft: true`）**：仅在 `pnpm dev` 本地可见，生产构建时自动从首页、列表、分类、标签、归档、RSS、Sitemap 与 Pagefind 搜索中彻底排除。
- **置顶（`pinned: true`）**：在首页和 `/posts` 列表中优先置顶展示。
- **本地图片与灯箱**：使用相对路径（如 `./diagram.png`）引用同仓图片，构建时自动经 Astro 优化输出至 `dist/_astro/`；点击文章正文图片可打开原生 `<dialog>` 灯箱放大预览（支持 `ESC` 或点击遮罩关闭）。

#### 技术写作语法速查

- **Callout 提示框**（支持 `NOTE`、`TIP`、`IMPORTANT`、`WARNING`、`CAUTION`，同行可自定义标题）：

  ```markdown
  > [!TIP] 写作小技巧
  > 正文支持加粗、`行内代码` 与数学公式。
  ```

- **KaTeX 数学公式**：行内使用 `$e^{i\pi} + 1 = 0$`，块级使用 `$$ ... $$`（构建期静态编译，字体本地打包，超宽公式自动横向滚动）。
- **Mermaid 图表**：使用 ` ```mermaid ` 代码块编写流程图/时序图等；仅在包含图表的页面按需加载本地 Mermaid 模块，并自动响应亮/暗主题切换重绘。

### 3. 发布日常动态（`src/content/memos/`）

在 `src/content/memos/` 下为每条动态新建一个独立的 `.md` 文件（例如 `2026-11-28-paper-desk.md`），无标题、无冗余独立详情页，按时间倒序呈现在 `/memos` 并支持标签筛选：

```markdown
---
pubDate: 2026-11-28T21:15:00+08:00
tags:
  - 日常
  - 阅读
draft: false
---

随手记录一段想法或摘录，也支持直接引用本地配图：

![配图说明](./assets/paper-notes.png)
```

### 4. 编辑关于页（`src/content/pages/about.md`）

直接修改 [`src/content/pages/about.md`](./src/content/pages/about.md) 的 `title`、`description` 与 Markdown 正文即可更新 `/about` 页面。

---

## 上线配置清单（Launch Checklist）

在首次将博客发布到生产环境前，请按顺序逐项完成以下配置：

### 1. 创建 Cloudflare Pages 项目并配置 GitHub Actions 凭据

- [ ] **创建 Cloudflare Pages 项目**：登录 [Cloudflare Dashboard](https://dash.cloudflare.com/) → **Workers & Pages** → **Create** → **Pages** → 选择 **Direct Upload**（无需绑定 Cloudflare Git 自动构建，由 GitHub Actions 统一把控门禁后再发布），创建项目并记下**项目名称**（例如 `my-blog`）。
- [ ] **获取 Account ID**：在 Cloudflare Dashboard 账户主页或 Workers & Pages 页面右侧边栏复制你的 **Account ID**。
- [ ] **创建 API Token**：进入 **My Profile → API Tokens → Create Token → Create Custom Token**，授予以下最小权限后生成并妥善保存 Token：
  - `Account` → `Cloudflare Pages` → `Edit`
- [ ] **配置 GitHub Repository Secrets & Variables**：打开博客 GitHub 仓库的 **Settings → Secrets and variables → Actions**：
  - 在 **Secrets** 标签页新增 2 个 Repository secrets：
    - `CLOUDFLARE_API_TOKEN`：上一步生成的 Cloudflare API Token
    - `CLOUDFLARE_ACCOUNT_ID`：你的 Cloudflare Account ID
  - 在 **Variables** 标签页新增 1 个 Repository variable：
    - `CLOUDFLARE_PAGES_PROJECT`：你的 Cloudflare Pages 项目名称

> **自动化发布流程说明（[`.github/workflows/deploy.yml`](./.github/workflows/deploy.yml)）**
> - 监听推送至 `main` 与指向 `main` 的 Pull Request，并发控制会自动取消过时的 PR 运行但不会中断正在进行的 `main` 生产发布。
> - 严格按顺序执行：`pnpm install --frozen-lockfile` → `pnpm lint` → `pnpm check` → `pnpm build`（含 Pagefind）→ `pnpm test` → `pnpm test:e2e`，任意门禁失败即阻断部署。
> - 全部门禁通过后由官方 `cloudflare/wrangler-action@v3` 发布 `dist/`：
>   - `main` 分支部署到 Cloudflare Pages **生产环境**（`--branch=main`）。
>   - 同仓 Pull Request 自动部署到对应**分支预览环境**（`--branch=<PR 分支名>`）。
>   - 来自外部 Fork 的 PR 会完整运行所有 CI 校验并自动跳过部署步骤，避免因无 Secrets 权限报错。

### 2. 更新正式域名与站点信息

- [ ] 在 Cloudflare Pages 项目的 **Custom domains** 中绑定你的正式域名（或确认使用 `<project>.pages.dev`）。
- [ ] 修改根目录 [`site.config.yml`](./site.config.yml) 中的 `siteUrl` 为正式 HTTPS 地址（如 `https://your-domain.com`），同步检查 `title`、`subtitle`、`description`、`author`、`socials` 与 `categories`。
- [ ] 按需替换默认社交分享封面 [`public/og-default.png`](./public/og-default.png) 与站点图标 [`public/favicon.svg`](./public/favicon.svg)。

### 3. 启用 Giscus 评论（可选）

若暂不启用评论，保持 `site.config.yml` 中 `giscus.enabled: false` 即可，文章页会自动优雅隐藏评论区且不产生任何前端报错。如需开启：

- [ ] 确保承载评论的 GitHub 仓库为 **Public（公开）** 状态（可使用本博客仓库，或另建一个独立的公开空仓库）。
- [ ] 在该仓库的 **Settings → General → Features** 中勾选开启 **Discussions**。
- [ ] 安装 [Giscus GitHub App](https://github.com/apps/giscus) 并授权访问上述公开仓库。
- [ ] 前往 [giscus.app/zh-CN](https://giscus.app/zh-CN) 填写仓库名、选择映射方式（默认 `pathname`）与 Discussion 分类（推荐 `Announcements` 或 `General`），获取生成的 `data-repo`、`data-repo-id`、`data-category`、`data-category-id`。
- [ ] 将上述 4 项填入 [`site.config.yml`](./site.config.yml) 的 `giscus` 区块，并将 `enabled` 设为 `true`。

### 4. 清理并替换内置演示内容

内置的演示文章与动态仅用于初次启动与验收完整排版效果，正式上线前请清理或替换为你自己的内容：

- [ ] 删除或替换内置演示长文与草稿模板：
  - `src/content/posts/editorial-paper-writing/`（含 `index.md` 与 `editorial-layout.png`）
  - `src/content/posts/technical-writing-showcase/`（含 `index.md` 与 `rendering-pipeline.png`）
  - `src/content/posts/draft-writing-template.mdx`
- [ ] 删除或替换内置演示动态（Memos）及配图：
  - `src/content/memos/2026-11-28-paper-desk.md`
  - `src/content/memos/2026-11-24-astro-static-thoughts.md`
  - `src/content/memos/2026-11-19-reading-notes.md`
  - `src/content/memos/assets/paper-notes.png`
- [ ] 编辑 [`src/content/pages/about.md`](./src/content/pages/about.md)，替换为你的个人简介与说明。
- [ ] *(提示)* 删除演示内容并写入正式文章后，若 `tests/build/` 或 `tests/e2e/` 中包含针对演示文章 slug 的验收断言，请同步更新为你的正式内容断言，并在本地执行 `pnpm lint && pnpm check && pnpm build && pnpm test && pnpm test:e2e` 确认全部通过后再推送上线。
