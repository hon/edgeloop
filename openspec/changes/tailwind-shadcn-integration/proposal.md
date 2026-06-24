## Why

三个前端 app（admin、dashboard、crypto）缺乏统一的 UI 组件库和样式体系，每个 app 使用不同的 CSS 策略（admin inline styles、dashboard/crypto 手写 CSS）。这导致基础 UI 组件（Button、Dialog、Table 等）需要自建，样式碎片化，无障碍支持缺失。接入 Tailwind CSS 4 + shadcn/ui 可以统一样式方案、提供高质量的基础组件库、支持亮暗主题一键切换。

## What Changes

- 在 `admin/web` 接入 Tailwind CSS 4 + shadcn/ui（首批试点 app）
- 新增 Tailwind CSS 4 配置（`@import "tailwindcss"` + CSS 变量主题）
- 新增 shadcn/ui 初始化（`components.json`、`lib/utils`、`components/ui/`）
- 新增常用 shadcn 组件：`button`、`dialog`、`select`、`table`、`tabs`、`card`、`badge`、`input`
- 更新 admin 的 Vite 配置，添加 `@tailwindcss/vite` 插件
- admin 的新组件/页面使用 shadcn UI 组件构建
- 保留 admin 现有组件原有样式（渐进式迁移，不一次性重写）

## Capabilities

### New Capabilities
- `admin--tailwind-theme`: admin 应用的 Tailwind CSS 4 主题配置，包含 CSS 变量、亮暗主题、shadcn 语义色板

### Modified Capabilities

（无 — 这是新增基础设施，不影响现有 spec 的行为要求）

## Impact

**影响的包：** admin/web（首批试点），后续扩展到 dashboard/crypto

**新增依赖：** `tailwindcss@latest`、`@tailwindcss/vite@latest`、`tailwindcss-animate`、`class-variance-authority`、`clsx`、`tailwind-merge`、`lucide-react`

**无破坏性变更：** 现有组件保持原有样式，新组件/页面使用新体系
