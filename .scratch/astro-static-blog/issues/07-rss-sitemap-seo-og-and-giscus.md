# 07: RSS、Sitemap、SEO / Open Graph 与 Giscus 评论集成

**What to build:** 补齐博客的内容分发、搜索引擎友好度、社交分享预览与文章讨论能力：生成仅包含已发布长文全文的 `/rss.xml`（排除草稿与 Memos）；基于根 YAML 站点 URL 自动生成 Sitemap；为全站页面输出规范的 Title、Description、Canonical URL、Open Graph 与 Twitter Card 元数据（长文优先使用自定义 `cover` 封面，缺省回退至根 YAML 配置的默认站点封面图）；在长文底部接入 Giscus 评论组件，当根 YAML 开启评论、关键参数齐全且文章未单独关闭时正常渲染并随站点亮/暗模式通过消息实时同步主题，参数留空时优雅隐藏且零控制台错误。

**Blocked by:** 02: 长文（Posts）内容管线、列表分页、首页文章与详情页阅读体验

**Status:** resolved

- [x] `/rss.xml` 输出合法 RSS 2.0 XML，包含已发布长文的完整标题、链接、摘要/正文与发布时间，严格排除草稿长文与 Memos
- [x] 构建产物包含基于根 YAML 站点根 URL 自动生成的 Sitemap 索引与站点地图文件
- [x] 全部页面具备规范的 Canonical URL、Description、Open Graph 与 Twitter Card 元标签；长文详情页优先使用文章自定义封面作为 OG 图，未设置时回退到默认站点 OG 图
- [x] Giscus 评论组件由根 YAML 参数与文章级 `comments` 开关控制：参数留空或禁用时静默不挂载且零前端错误；启用时挂载并监听站点亮/暗色切换实时同步 Giscus 主题
- [x] 通过真实构建产物断言（RSS XML 校验、Sitemap、OG 封面优先级与回退、未配置 Giscus 隐藏）及 Playwright 无报错校验覆盖全部外部契约

## Comments

- 2026-11-30: Merged into `feat/astro-static-blog` (`5d4e6e4`), RSS sanitization cleanup, cover OG priority test, and enabled Giscus Playwright E2E completed in `e236f90`.
