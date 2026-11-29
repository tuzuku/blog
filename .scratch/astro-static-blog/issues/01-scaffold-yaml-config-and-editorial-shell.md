# 01: 项目骨架、根 YAML 单点配置、Editorial Paper 双色壳与测试基线

**What to build:** 搭建可独立运行与构建的 Astro 纯静态个人博客最小闭环：通过根目录单一 YAML 配置文件统一驱动站点名称、副标题、简介、作者信息、站点根 URL、导航栏、预设分类、社交链接、分页参数、默认封面与评论占位并在构建前做 Schema 强校验；呈现「温暖纸张 / 社论阅读风（Editorial Paper）」亮暗双色界面（暖米白纸底 / 暖炭灰暗底 + 陶土暖色点缀 + 系统原生字体栈 + 首屏无白屏闪烁），提供响应式顶部导航、跟随系统并可持久化的双色切换按钮、含作者简介与社交入口的首页壳，以及纯 Markdown 维护的 `/about` 关于页；同时确立本项目的两层测试基线（YAML 配置 Schema 校验单测 + 真实静态构建产物断言与本地预览浏览器冒烟测试）及 Biome + TypeScript strict + `astro check` 质量门禁。

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] 项目使用 `pnpm`、Astro 纯静态输出模式、Tailwind CSS v4（Vite 插件接入）与 Typography 插件、TypeScript strict 模式和 Biome，且不引入 React/Preact/Vue/Svelte 等前端框架运行时
- [x] 根目录提供单一 YAML 站点配置文件，同时被 Astro 框架配置入口（读取根 URL 等）与页面内容层消费，日常修改站点身份、导航、预设分类与社交链接无需编辑代码
- [x] 站点配置读取层对 YAML 进行 Zod 强校验，针对缺失必填项、非法 URL 或非法分页参数在测试和构建前给出清晰报错
- [x] 全站采用 Editorial Paper 双色视觉（暖米白亮底 / 暖炭灰暗底 + 陶土暖色点缀 + 系统原生字体栈），默认跟随系统偏好，支持顶部按钮手动切换并在刷新后保持选择且暗色首屏无白屏闪烁
- [x] 提供响应式顶部导航（首页、文章、动态、归档、关于、主题切换与移动端菜单）、带个人简介与社交入口的首页壳，以及由纯 Markdown 驱动的 `/about` 页面
- [x] 具备可运行的 Vitest 测试（覆盖 YAML 配置正反用例及真实 `pnpm build` 产物的静态页面断言）与 Playwright 预览服务冒烟测试（验证双色切换与刷新持久化），且 Biome、`astro check`、`pnpm build` 与全部测试均通过

## Comments

- 2026-11-30: Merged into `feat/astro-static-blog` (`3a985e9`), refined in code-review fix (`e236f90`), all gates passing.
