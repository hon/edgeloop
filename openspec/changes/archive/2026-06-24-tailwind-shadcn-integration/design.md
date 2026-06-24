## Context

三个前端 app 使用不同的样式方案：admin 用 inline styles（亮色），dashboard/crypto 用手写 CSS 自定义属性（暗色）。没有统一的 UI 组件库，基础 UI 元素（Button、Dialog、Table）要么自建要么缺失。新创建的 `@hon/edgeloop/shared-ui` 共享业务组件包也需要统一的基础 UI 层支持。

Tailwind CSS 4 已稳定发布，支持通过 Vite 插件零配置集成。shadcn/ui 已适配 Tailwind CSS 4，提供按需安装的 Radix UI 基础组件。

## Goals / Non-Goals

**Goals:**
- 在 `admin/web` 接入 Tailwind CSS 4 + shadcn/ui（首批试点）
- 建立统一的 CSS 变量主题体系（OKLCH 色域、亮暗双主题）
- 安装常用 shadcn 基础组件（button、dialog、select、table、tabs、card、badge、input）
- 后续新页面/新组件直接用 shadcn 构建

**Non-Goals:**
- 不重写 admin 现有组件（渐进迁移）
- 不同时接入 dashboard/crypto（留待后续 PR）
- 不修改 `@hon/edgeloop/shared-ui` 包（后续再迁移至 Tailwind）
- 不引入 CSS-in-JS 或其他样式方案

## Decisions

### Decision 1: Tailwind CSS 4（而非 v3）
- **原因：** Tailwind CSS 4 已稳定，使用 Vite 原生插件（`@tailwindcss/vite`），无需 PostCSS 配置，性能更好
- **v3 方案：** 需要 PostCSS + `tailwind.config.js`，配置更重
- **结论：** 直接上 v4，跳过 v3

### Decision 2: admin 作为首批试点
- **原因：** admin 现有 CSS 最少（只有 17 行 reset），几乎全是 inline styles，迁移阻力最小
- **dashboard/crypto：** 各有 300+ 行手写 CSS，需要更多迁移工作

### Decision 3: 使用 `@theme inline` 而非传统 `tailwind.config.js`
- Tailwind CSS 4 支持 CSS 内联主题配置，与 shadcn 的 CSS 变量体系天然配合
- 旧版 `tailwind.config.js` 在 v4 中弃用

### Decision 4: shadcn 组件安装在 `admin/web/src/components/ui/`
- 符合 shadcn 官方推荐的别名模式（`@/components/ui`）
- 每个组件单独安装，不引入全量库
- 共享业务组件（`@hon/edgeloop/shared-ui`）后续可引用这些基础组件

## Risks / Trade-offs

- **Tailwind 学习曲线** → admin 现有 inline styles 直接对应 Tailwind utility class，迁移相对平滑
- **CSS 变量体系变更** → shadcn 使用 OKLCH 色域，与 dashboard/crypto 现有的 `--bg: #0f1117` hex 体系不同，需要两套体系并存
- **shadcn 版本漂移** → 锁定 `components.json` 确保版本一致
- **构建体积增加** → Tailwind v4 的 JIT 引擎仅生成实际使用的 CSS，shadcn 组件按需安装，增量可控
