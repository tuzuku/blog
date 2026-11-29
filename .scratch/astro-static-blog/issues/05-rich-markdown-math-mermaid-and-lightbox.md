# 05: 技术写作富文本增强（Shiki 双色复制、Callout、KaTeX、Mermaid 与图片灯箱）

**What to build:** 为技术长文与 Markdown 内容补齐高水准的排版与交互能力：代码块支持 Shiki 双主题高亮（自动随亮/暗色切换）、语言标签、横向滚动与一键复制反馈；支持语义化 Callout 提示框（NOTE、TIP、WARNING、IMPORTANT、CAUTION）；支持构建期静态编译的行内与块级 LaTeX 数学公式（本地打包 KaTeX 样式与字体、零外部 CDN、块级公式可横向滚动）；支持客户端按需加载本地打包的 Mermaid 图表（仅含图表的页面才请求 Mermaid，随亮/暗主题切换即时重绘）；支持文章图片点击弹出轻量原生灯箱放大查看（点击遮罩或按 ESC 关闭）。内置第 2 篇全特性演示长文集中展示上述所有能力。

**Blocked by:** 02: 长文（Posts）内容管线、列表分页、首页文章与详情页阅读体验

**Status:** resolved

- [x] 代码块使用 Shiki 双主题输出，随站点亮/暗模式自动切换配色，显示编程语言标签并提供带复制成功反馈的一键复制按钮
- [x] 支持 `NOTE`、`TIP`、`WARNING`、`IMPORTANT`、`CAUTION` 语义化 Callout 提示框，在亮/暗双色模式下均有清晰区分度与视觉层次
- [x] 行内与块级 LaTeX 数学公式在构建期静态渲染为 KaTeX HTML，KaTeX CSS 与字体本地打包随站分发（零外链 CDN），且超宽块级公式支持横向滚动
- [x] Mermaid 代码块在含图表的页面由客户端按需动态加载本地打包的 Mermaid 渲染为 SVG，切换亮/暗色主题时自动重绘；不含 Mermaid 的页面不请求 Mermaid 脚本资源
- [x] 文章正文图片点击后以原生轻量灯箱放大展示，支持点击遮罩或按 ESC 键关闭
- [x] 附带第 2 篇覆盖代码、Callout、公式、Mermaid 与图片灯箱的全特性演示长文，并通过静态产物断言与 Playwright 交互测试验证所有能力（含无 Mermaid 页面零 Mermaid 网络请求断言）

## Comments

- 2026-11-30: Merged into `feat/astro-static-blog` (`081554c`), modularized markdown plugins & added responsive `srcset` assertions in `e236f90`.
