# 04: 微博客时间线（Memos）与首页最近动态预览

**What to build:** 落地轻量碎片流「微博客时间线（Memos）」的完整创作与浏览体验：作者以每条一个独立 Markdown 文件的方式随手记录无标题短动态（含时间戳、Markdown 正文、可选本地配图与可选标签）；读者可在 `/memos` 页面按时间倒序瀑布流浏览全部动态，支持按标签筛选与分页/展开加载，且单条动态不生成冗余独立详情页和评论区；同时在首页中部呈现最近 2–3 条动态预览（条数由根 YAML 配置）与「查看全部」入口。内置 3 条演示动态覆盖多标签与 Markdown 排版。

**Blocked by:** 01: 项目骨架、根 YAML 单点配置、Editorial Paper 双色壳与测试基线

**Status:** resolved

- [x] Memos 内容集合支持每条动态独立 Markdown 文件，校验发布时间、正文与可选标签，并支持同仓本地配图渲染
- [x] `/memos` 页面以时间倒序瀑布流展示无标题短动态，支持按标签筛选（含「全部」重置）以及按 YAML 配置条数的分页或展开查看更多，且不生成单条动态的独立详情页或评论区
- [x] 首页中部展示最新若干条 Memos 预览（条数取自根 YAML 配置）并提供直达 `/memos` 的「查看全部」入口
- [x] 附带 3 条演示动态，并通过 Schema 单测、构建产物断言及 Playwright 交互测试验证瀑布流顺序、标签筛选、分页/展开与首页预览

## Comments

- 2026-11-30: Merged into `feat/astro-static-blog` (`49c3a3a`), View Transitions history state & spec scope alignment completed in `945eceb` and `e236f90`.
