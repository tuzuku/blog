---
title: 技术写作排版全特性展示：代码、提示框、数学公式与图表
description: 集中演示 Shiki 双主题代码高亮与复制、五类语义化 Callout 提示框、构建期 KaTeX 数学公式、按需双色 Mermaid 图表以及原生图片灯箱体验。
pubDate: 2026-03-22
updatedDate: 2026-03-24
category: 技术
tags:
  - Markdown
  - KaTeX
  - Mermaid
  - 排版
pinned: false
draft: false
cover: ./rendering-pipeline.png
comments: true
---

一篇耐读的技术长文，离不开清晰的代码高亮、层次分明的提示框、精准的数学推导、直观的流程图表以及随时可以放大的配图。本文作为站点的第 2 篇演示长文，完整呈现这套纯静态博客在技术写作排版上的全部能力。

## 代码高亮与一键复制

站点在构建期通过 Shiki 输出双主题 CSS 变量（`vitesse-light` 与 `vitesse-dark`），代码块的颜色会随着顶部亮/暗色切换实时同步，无需重新渲染页面。每个代码块顶部都会自动展示编程语言标签与一键复制按钮，超长代码行也会自动触发横向滚动而不撑破 `68ch` 阅读列宽。

### TypeScript 双主题示例

```ts
export interface MarkdownPipelineConfig {
  readonly syntaxHighlight: "shiki";
  readonly excludeLangs: readonly string[];
  readonly dualTheme: { readonly light: string; readonly dark: string };
}

export function describePipeline(config: MarkdownPipelineConfig): string {
  const excluded = config.excludeLangs.join(", ");
  return `Shiki(${config.dualTheme.light} / ${config.dualTheme.dark}) -> 排除语言 [${excluded}]，其余代码块在构建期静态输出双色 Token 与一键复制按钮`;
}
```

### 常用校验与构建命令

```bash
pnpm lint && pnpm check && pnpm build
```

## 语义化 Callout 提示框

借助兼容 GitHub 与 Obsidian 语法的零依赖提示框转换插件，五类常见语义提示都会在构建期生成独立的 `<aside>` 语义结构与专属图标，并在亮/暗双色模式下保持柔和克制的纸刊对比度。

> [!NOTE]
> **补充说明（NOTE）**：提示框正文完整支持 **加粗**、`行内代码` 以及行内公式 $O(n \log n)$ 等标准 Markdown 语法。

> [!TIP] 写作小技巧
> 在提示框标记同行追加文字即可自定义标题；若省略自定义标题，则自动展示该语义分类对应的默认中文标签。

> [!IMPORTANT]
> **关键架构约束（IMPORTANT）**：Astro 7 默认使用 Rust 编写的 Sätteri 管线，接入 `remark-math`、`rehype-katex` 与自定义提示框/图表插件时需显式启用 `@astrojs/markdown-remark` 的 `unified()` 处理器。

> [!WARNING]
> **注意性能边界（WARNING）**：请勿在普通页面中静态导入重型可视化依赖，所有 Mermaid 渲染脚本都应保持按需动态加载，以免拖慢纯文本文章的首屏打开速度。

> [!CAUTION]
> **高危操作提醒（CAUTION）**：修改根配置文件 `site.config.yml` 中的预设主分类名称前，请先确认已有文章的 `category` 字段已同步更新，否则构建期 Schema 校验将主动阻断发布。

## 构建期静态 KaTeX 数学公式

数学公式由 `remark-math` 与 `rehype-katex` 在构建阶段直接编译为静态 HTML，KaTeX 样式表与 `.woff2` 字体全部通过 Vite 本地打包并随站分发，彻底摆脱外部 CDN 依赖。

### 行内公式与中文混排

在分析算法复杂度与数值稳定性时，我们常将公式直接嵌入正文句子中，例如欧拉恒等式 $e^{i\pi} + 1 = 0$、排序下界 $\Omega(n \log n)$，或高斯分布密度函数 $p(x) = \frac{1}{\sqrt{2\pi\sigma^2}}\exp\left(-\frac{(x-\mu)^2}{2\sigma^2}\right)$。

### 超宽块级公式与横向滚动保护

对于包含多组求和与矩阵展开的长公式，块级容器 `.katex-display` 会自动启用水平滚动保护，确保移动端与桌面端阅读列宽均不发生横向溢出：

$$
\mathcal{L}(\theta) = -\frac{1}{N} \sum_{i=1}^{N} \sum_{c=1}^{C} y_{i,c} \log \frac{\exp\left(\mathbf{w}_c^\top \phi(\mathbf{x}_i; \theta) + b_c\right)}{\sum_{k=1}^{C} \exp\left(\mathbf{w}_k^\top \phi(\mathbf{x}_i; \theta) + b_k\right)} + \frac{\lambda}{2} \|\theta\|_2^2 + \gamma \sum_{l=1}^{L} \left\| \mathbf{W}^{(l)} \right\|_F^2
$$

## 按需加载的双色 Mermaid 图表

为了让普通文章保持零 Mermaid 网络请求开销，构建期插件会把 `mermaid` 代码块排除在 Shiki 之外，并把原始语法安全保留在 `data-mermaid-source` 属性中。浏览器仅在检测到当前页面存在图表容器时，才按需动态加载本地打包的 Mermaid 模块并渲染为 SVG。

### 静态构建与渲染流程图

```mermaid
flowchart LR
  MD["Markdown / MDX 源码"] --> UNIFIED["Astro unified() 管线"]
  UNIFIED --> SHIKI["Shiki 双主题代码块"]
  UNIFIED --> CALLOUT["语义化 Callout"]
  UNIFIED --> KATEX["静态 KaTeX 公式"]
  UNIFIED --> MERMAID["Mermaid 源码容器"]
  SHIKI --> HTML["纯静态 dist/ 产物"]
  CALLOUT --> HTML
  KATEX --> HTML
  MERMAID --> HTML
```

### 亮暗主题切换重绘时序

```mermaid
sequenceDiagram
  actor Reader as 读者
  participant Shell as 主题切换器
  participant Mermaid as Mermaid 渲染器
  Reader->>Shell: 点击亮/暗色切换按钮
  Shell->>Shell: 切换 html.dark 并写入 localStorage
  Shell-->>Mermaid: 派发 theme:change 事件
  Mermaid->>Mermaid: 读取 data-mermaid-source 重新渲染 SVG
  Mermaid-->>Reader: 展示匹配当前纸张主题的新图表
```

## 同仓配图与原生图片灯箱

文章内的所有本地配图同样由 Astro 内置资源管线在构建时优化为现代格式并输出至 `_astro/` 目录。点击下方示意图即可唤起基于原生 `<dialog>` 的轻量图片灯箱，放大查看细节，并支持点击遮罩背景、关闭按钮或按下 `ESC` 键退出预览。

![静态博客技术写作渲染管线示意](./rendering-pipeline.png)

## 小结

从双主题代码块、语义化提示框到零外链 KaTeX 数学公式、按需重绘的 Mermaid 图表以及轻量原生灯箱，整套技术写作增强完全建立在纯静态输出与零前端框架运行时之上，既满足硬核技术记录的表达力，也守住了安静迅速的社论阅读体验。
