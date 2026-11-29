# 09: GitHub Actions 门禁流水线、Cloudflare Pages 自动部署与上线清单

**What to build:** 交付可直接投入生产的自动化校验与部署流水线及清晰的上线配置文档：在 GitHub Actions 中配置统一工作流，触发于 `main` 分支推送与 Pull Request，依次执行依赖安装、Biome 检查、`astro check` 类型校验、生产构建（含 Pagefind 索引）与自动化测试，全部门禁通过后调用官方 `cloudflare/wrangler-action` 将静态构建目录发布到 Cloudflare Pages（`main` 发布生产环境，PR 自动发布预览环境）；同时在项目 README / 上线指南中清晰说明 GitHub Secrets 配置项、自定义域名更新方式、Giscus 公开仓库启用步骤与演示内容替换指南。

**Blocked by:** 03: 分类、标签与按年归档聚合浏览; 08: Astro View Transitions 全局过渡与跨页交互生命周期收敛

**Status:** resolved

- [x] 提供 GitHub Actions 持续集成与部署工作流，监听 `main` 分支 push 与 Pull Request，并配置并发取消机制与最小权限
- [x] 工作流按顺序执行依赖缓存/安装、Biome 校验、`astro check`、含 Pagefind 的完整静态构建以及自动化测试，任意门禁失败即阻断部署
- [x] 门禁通过后通过官方 `cloudflare/wrangler-action` 发布静态构建产物至 Cloudflare Pages：`main` 分支部署生产环境，Pull Request 部署分支预览环境，凭证与项目名全部通过 Secrets/Variables 注入
- [x] 提供清晰简洁的上线配置清单与本地开发说明文档，涵盖 Cloudflare API Token / Account ID / 项目名配置、根 YAML 正式域名修改、Giscus Public 仓库与 Discussions 启用步骤及演示内容清理提示
- [x] 本地完整执行工作流对应的全部校验与测试命令（Biome、`astro check`、构建含 Pagefind、Vitest 与 Playwright E2E）全部绿灯通过

## Comments

- 2026-11-30: Merged into `feat/astro-static-blog` (`1a4d78a`), verified in `e236f90`.
