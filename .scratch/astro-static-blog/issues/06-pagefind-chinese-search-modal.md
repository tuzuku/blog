# 06: Pagefind 中文全文搜索与快捷键弹窗

**What to build:** 落地零后端的站内中文全文检索体验：在静态构建完成后自动使用 Pagefind 对产出 HTML 生成支持中文分词的分片索引，精准收录已发布长文与 Memos 正文内容，排除导航栏、页脚及草稿文章噪声；前端在顶部导航提供搜索入口并监听全局 `Cmd/Ctrl + K` 快捷键唤起轻量原生搜索弹窗，实时检索中英文关键词并展示高亮摘要与直达链接。

**Blocked by:** 02: 长文（Posts）内容管线、列表分页、首页文章与详情页阅读体验; 04: 微博客时间线（Memos）与首页最近动态预览

**Status:** resolved

- [x] 生产构建脚本在 Astro 静态构建完成后自动运行 Pagefind 生成静态分片索引至构建产物目录
- [x] 页面正确标记搜索索引边界，确保已发布长文与 Memos 正文可被中文与英文关键词检索，同时排除导航、页脚等重复壳层及 `draft: true` 草稿文章
- [x] 点击顶部搜索按钮或按下 `Cmd/Ctrl + K` 可打开轻量原生搜索弹窗（支持 ESC / 遮罩关闭），输入中文关键词返回匹配的长文与 Memos 结果并可点击跳转
- [x] 静态产物断言验证 Pagefind 索引生成与草稿不可见，Playwright E2E 验证快捷键唤起、中文检索长文与 Memos 以及结果导航

## Comments

- 2026-11-30: Merged into `feat/astro-static-blog` (`5933322`), verified in `e236f90`.
