# 08: Astro View Transitions 全局过渡与跨页交互生命周期收敛

**What to build:** 全站启用 Astro `ClientRouter`（View Transitions）实现平滑无白屏页面过渡，并将全站所有客户端交互脚本统一收敛到 Astro 页面生命周期事件中，彻底消除软导航后的主题闪烁、状态丢失、交互失效或事件监听器重复绑定问题。覆盖多跳导航场景下亮暗主题切换、移动端导航、TOC 滚动高亮、代码一键复制、Mermaid 按需渲染与双色重绘、图片灯箱、Memos 标签筛选、Pagefind 搜索弹窗以及 Giscus 评论重挂载。

**Blocked by:** 04: 微博客时间线（Memos）与首页最近动态预览; 05: 技术写作富文本增强（Shiki 双色复制、Callout、KaTeX、Mermaid 与图片灯箱）; 06: Pagefind 中文全文搜索与快捷键弹窗; 07: RSS、Sitemap、SEO / Open Graph 与 Giscus 评论集成

**Status:** resolved

- [x] 全站启用 Astro View Transitions（`ClientRouter`），在首页、文章列表、文章详情、动态、分类、标签、归档与关于页之间切换时实现平滑过渡
- [x] 在暗色模式下跨页软导航全程无白屏闪烁，主题状态准确保持，且手动切换主题在导航后依然正常生效（无重复绑定导致一次点击触发两次切换）
- [x] 从非图表页软导航到含 Mermaid 的文章页时，Mermaid 正常渲染且切换主题能实时重绘；代码复制、图片灯箱、目录滚动高亮、Memos 标签筛选、Pagefind `Cmd/Ctrl + K` 弹窗与 Giscus 在软导航后均正常工作
- [x] Playwright 多跳端到端测试覆盖完整跨页用户旅程，验证上述交互在 View Transitions 切换前后全部稳定无控制台报错

## Comments

- 2026-11-30: Merged into `feat/astro-static-blog` (`945eceb`), Giscus unified under `lifecycle.ts` & verified across soft nav in `e236f90`.
