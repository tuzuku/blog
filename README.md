# tuzuku — 纯静态中文个人博客

基于 **Astro** 打造的 100% 纯静态、零前端框架运行时的简体中文个人博客，采用极简纸张社论阅读风格，聚焦长文写作与沉浸阅读。

## 核心特性

- **纯静态与零运行时开销**：锁定 `output: "static"`，不引入 React/Vue/Svelte 等 UI 框架，仅用极简原生 TypeScript 实现交互，并支持 Astro `ClientRouter` 视图过渡与亮/暗双主题。
- **聚焦阅读的极简结构**：首页直接分页展示文章列表（`/`、`/2`…），顶部导航精简为「首页」与「归档」，内置分类页、标签页、按年份归档、宽屏页边目录（TOC）、移动端折叠目录、阅读进度条与上下篇导航。
- **单点声明式配置**：根目录 [`site.config.yml`](./site.config.yml) 集中管理站点身份、域名、导航、预设主分类、社交链接、分页条数、站点头像、默认封面与 Giscus 评论，构建期由 Zod Schema 强校验。
- **构建期站点头像与 Favicon**：集成 `@winkfold/avatars`，构建时生成内联 SVG 头像（顶部栏带轻量鼠标微动效）并同步输出 `/favicon.svg`，修改 YAML 配置即可切换风格与色板。
- **完备的技术写作能力**：Shiki 双主题代码高亮（语言标签 + 一键复制）、5 类语义化 Callout 提示框、构建期静态 KaTeX 数学公式（零外部 CDN）、按需加载并随亮/暗主题自动重绘的 Mermaid 图表、同仓本地图片优化与原生 `<dialog>` 灯箱。
- **搜索、订阅与自动发布**：Pagefind 中文全文搜索（`Cmd/Ctrl + K`）、全文 RSS（`/rss.xml`）、自动 Sitemap、Open Graph 元数据、可选 Giscus 评论，以及 GitHub Actions 门禁 + Cloudflare Pages 自动生产/预览部署。

## 主要路由

| 路径 | 说明 |
| --- | --- |
| `/`、`/2`… | 首页文章列表（置顶优先，按发布时间倒序分页） |
| `/posts/<slug>` | 文章详情页（固定永久链接） |
| `/archive` | 按年份聚合的文章归档 |
| `/categories`、`/categories/<category>` | 分类索引与分类文章列表 |
| `/tags`、`/tags/<tag>` | 标签索引与标签文章列表 |
| `/rss.xml` | 全文 RSS 订阅源 |
| `/sitemap-index.xml` | 自动生成的站点地图 |
| `/robots.txt` | 动态生成的搜索引擎爬虫规则与 Sitemap 声明 |
| `/favicon.svg` | 由 `siteAvatar` 配置动态生成的站点图标 |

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
| `pnpm test:unit` | 运行 Vitest 单元测试（站点 YAML 配置、长文 Schema 校验与 CI 部署契约） |
| `pnpm test:build` | 针对 `dist/` 静态构建产物运行 Vitest 断言（需先执行 `pnpm build`） |
| `pnpm test` | 运行全部 Vitest 测试（单元测试 + 构建产物测试） |
| `pnpm test:e2e` | 启动本地预览服务并运行 Playwright 端到端浏览器测试 |

> 提示：`pnpm dev` 阶段不会重新生成 Pagefind 索引；如需在本地体验站内全文搜索，请先执行 `pnpm build && pnpm preview`。

---

## 站点配置与日常写作

### 1. 修改站点配置（`site.config.yml`）

所有站点级信息集中在根目录 [`site.config.yml`](./site.config.yml)，日常修改无需改动代码；字段缺失或格式非法会在 `pnpm check` / `pnpm build` 阶段立即报错。

- `title` / `description`（以及可选 `subtitle`）：站点名称、SEO 简介与副标题。
- `siteUrl`：正式站点根地址（合法的 `http://` 或 `https://` URL），统一驱动 Astro `site`、Canonical、Sitemap、RSS 与 OG 链接。
- `lang`：页面语言标记（默认 `zh-CN`，同时开启 Pagefind 中文分词）。
- `author`：`name`（以及可选的 `bio`、`avatar`、`location`）。
- `nav`：顶部导航项列表（`label` 与站内/外部 `href`，默认 `首页` 与 `归档`）。
- `categories`：预设主分类列表（不可重复），文章 Frontmatter 中的 `category` 会对照此列表强校验。
- `socials`：页脚社交链接（`label` 与 `href`）。
- `pagination`：`homePostsCount`（首页每页展示的文章条数，正整数，默认 `10`）。
- `siteAvatar`：由 `@winkfold/avatars` 生成站点头像与 `/favicon.svg`：
  - `name`：随机种子字符串（默认使用 `author.name`）。
  - `variant`：头像风格包（`doodles`、`stamps`、`blocks`、`profiles`、`bloom`、`pixels`、`all`）。
  - `colors`：预设色板（`editorial`、`sunny`、`vivid`、`pastel`、`ocean`、`candy`、`earth`、`mono`、`boring`）或自定义十六进制色值数组。
  - `shape`：外轮廓形状（`auto`、`circle`、`squircle`、`square`）。
  - `avatar`（可选）：锁定具体头像 ID（如 `doodles/winking`）。
- `defaultOgImage`：文章未设置自定义封面时的回退 OG 图路径（默认 `/og-default.png`，对应 [`public/og-default.png`](./public/og-default.png)）。
- `giscus`：评论开关与仓库参数（`enabled`、`repo`、`repoId`、`category`、`categoryId`、`mapping`、`lang`）。

### 2. 撰写文章（`src/content/posts/`）

在 `src/content/posts/` 下新建 Markdown 文件（支持 `.md` 与 `.mdx`）。若文章包含本地配图，建议使用同名目录存放（如 `src/content/posts/my-article/index.md`），永久链接自动固定为 `/posts/my-article`，不受分类或发布日期变动影响。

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

- **草稿（`draft: true`）**：仅在 `pnpm dev` 本地可见，生产构建时自动从首页、分类、标签、归档、RSS、Sitemap 与 Pagefind 搜索中排除。
- **置顶（`pinned: true`）**：在首页文章列表中优先置顶展示。
- **本地图片与灯箱**：使用相对路径（如 `./diagram.png`）引用同仓图片，构建时经 Astro 自动优化输出至 `dist/_astro/`；点击文章图片可打开原生 `<dialog>` 灯箱预览（支持 `ESC` 或点击遮罩关闭）。

#### 写作扩展语法速查

- **Callout 提示框**（支持 `NOTE`、`TIP`、`IMPORTANT`、`WARNING`、`CAUTION`，同行可自定义标题）：

  ```markdown
  > [!TIP] 写作小技巧
  > 正文支持加粗、`行内代码` 与数学公式。
  ```

- **KaTeX 数学公式**：行内使用 `$e^{i\pi} + 1 = 0$`，块级使用 `$$ ... $$`（构建期静态编译，字体本地打包，超宽公式自动横向滚动）。
- **Mermaid 图表**：使用 ` ```mermaid ` 代码块编写流程图/时序图等；仅在包含图表的页面按需加载本地 Mermaid 模块，并随亮/暗主题切换自动重绘。

---

## 上线发布清单（Launch Checklist）

在首次将博客发布到生产环境前，按顺序完成以下配置：

### 1. 创建 Cloudflare Pages 项目并配置 GitHub Actions 凭据

- [ ] **创建 Cloudflare Pages 项目**：登录 [Cloudflare Dashboard](https://dash.cloudflare.com/) → **Workers & Pages** → **Create** → **Pages** → 选择 **Direct Upload**（无需在 Cloudflare 侧绑定 Git 自动构建，由 GitHub Actions 统一跑完检查后发布），创建项目并记下**项目名称**。
- [ ] **获取 Account ID**：在 Cloudflare Dashboard 账户主页或 Workers & Pages 页面右侧边栏复制 **Account ID**。
- [ ] **创建 API Token**：进入 **My Profile → API Tokens → Create Token → Create Custom Token**，授予以下最小权限后生成并保存：
  - `Account` → `Cloudflare Pages` → `Edit`
- [ ] **配置 GitHub Repository Secrets & Variables**：打开博客 GitHub 仓库的 **Settings → Secrets and variables → Actions**：
  - 在 **Secrets** 新增 2 项：
    - `CLOUDFLARE_API_TOKEN`：上一步生成的 Cloudflare API Token
    - `CLOUDFLARE_ACCOUNT_ID`：你的 Cloudflare Account ID
  - 在 **Variables** 新增 1 项：
    - `CLOUDFLARE_PAGES_PROJECT`：你的 Cloudflare Pages 项目名称

> **自动化发布流程说明（[`.github/workflows/deploy.yml`](./.github/workflows/deploy.yml)）**
> - 监听推送至 `main` 与指向 `main` 的 Pull Request，并发控制会自动取消过时的 PR 运行，不会中断正在进行的 `main` 生产发布。
> - 严格按顺序执行：`pnpm install --frozen-lockfile` → `pnpm lint` → `pnpm check` → `pnpm build`（含 Pagefind）→ `pnpm test` → `pnpm test:e2e`，任意门禁失败即阻断部署。
> - 全部门禁通过后由官方 `cloudflare/wrangler-action@v3` 发布 `dist/`：
>   - `main` 分支部署到 Cloudflare Pages **生产环境**（`--branch=main`）。
>   - 同仓 Pull Request 自动部署到对应**分支预览环境**（`--branch=<PR 分支名>`）。
>   - 来自外部 Fork 的 PR 会运行全部 CI 校验并自动跳过部署步骤。

### 2. 核对正式域名与站点信息

- [ ] 在 Cloudflare Pages 项目的 **Custom domains** 中绑定正式域名（或先使用 `<project>.pages.dev`）。
- [ ] 核对根目录 [`site.config.yml`](./site.config.yml) 中的 `siteUrl`、`title`、`subtitle`、`description`、`author`、`socials`、`categories` 与 `siteAvatar`。
- [ ] 检查默认社交分享封面 [`public/og-default.png`](./public/og-default.png)，确认图中显示的域名与 `siteUrl` 一致。

### 3. 启用 Giscus 评论（可选）

若暂不启用评论，保持 `site.config.yml` 中 `giscus.enabled: false` 即可，文章页会自动隐藏评论区。如需开启：

- [ ] 确保承载评论的 GitHub 仓库为 **Public（公开）** 状态（可使用本博客仓库，或另建一个独立的公开空仓库）。
- [ ] 在该仓库的 **Settings → General → Features** 中开启 **Discussions**。
- [ ] 安装 [Giscus GitHub App](https://github.com/apps/giscus) 并授权访问上述仓库。
- [ ] 前往 [giscus.app/zh-CN](https://giscus.app/zh-CN) 填写仓库名、选择映射方式（默认 `pathname`）与 Discussion 分类（推荐 `Announcements` 或 `General`），获取 `data-repo`、`data-repo-id`、`data-category`、`data-category-id`。
- [ ] 将上述 4 项填入 [`site.config.yml`](./site.config.yml) 的 `giscus` 区块，并将 `enabled` 设为 `true`。
