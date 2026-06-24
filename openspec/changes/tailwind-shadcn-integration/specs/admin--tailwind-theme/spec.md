## ADDED Requirements

### Requirement: Tailwind CSS 4 集成
admin/web 应用 SHALL 集成 Tailwind CSS 4，使用 `@tailwindcss/vite` 插件，不依赖 PostCSS 配置。

#### Scenario: Vite 插件注册
- **WHEN** Vite 启动
- **THEN** `@tailwindcss/vite` 插件已注册在 `vite.config.ts` 中

#### Scenario: Tailwind 入口文件
- **WHEN** 构建时扫描 CSS 入口
- **THEN** `index.css`（或等效入口文件）包含 `@import "tailwindcss"` 指令

### Requirement: shadcn/ui 初始化
admin/web 应用 SHALL 通过 `npx shadcn@latest init` 完成初始化，生成 `components.json`、`lib/utils.ts` 和 CSS 变量体系。

#### Scenario: components.json 存在
- **WHEN** 项目已初始化
- **THEN** `components.json` 文件存在于项目根目录，包含正确的别名和主题配置

#### Scenario: cn() 工具函数
- **WHEN** 从 `@/lib/utils` 导入
- **THEN** `cn()` 函数可用，合并 Tailwind class 并处理冲突

### Requirement: 常用基础组件安装
admin/web 应用 SHALL 安装以下 shadcn 基础组件：`button`、`dialog`、`select`、`table`、`tabs`、`card`、`badge`、`input`。

#### Scenario: 组件文件存在
- **WHEN** 检查 `src/components/ui/` 目录
- **THEN** 每个安装的组件有对应的 `.tsx` 文件

#### Scenario: 组件可导入使用
- **WHEN** 从 `@/components/ui/button` 导入
- **THEN** `Button` 组件渲染为 `<button>` 标签并应用 Tailwind 样式

### Requirement: 亮暗主题切换
admin/web 应用 SHALL 支持通过 CSS class `dark` 切换亮暗主题，使用 shadcn 定义的 CSS 变量体系（OKLCH 色域）。

#### Scenario: 暗色模式渲染
- **WHEN** `<html>` 或 `<body>` 元素包含 `class="dark"`
- **THEN** UI 组件使用暗色色板变量渲染

#### Scenario: 亮色模式渲染
- **WHEN** `<html>` 或 `<body>` 元素不包含 `class="dark"`
- **THEN** UI 组件使用亮色色板变量渲染
