## Context

数字货币 Scanner 应用 (`src/apps/crypto/web/`) 目前使用 React 19 + Vite + react-router-dom，5 个页面各自独立渲染，通过 `<div className="app">` 居中布局（max-width: 640px），页面间靠"← 返回"链接跳转。缺少全局导航结构。

已有可参考的 navigation 实现：`src/apps/admin/web/src/components/layout/Sidebar.tsx`（管理后台侧边栏），但 crypto 的需求更轻量，无需复用 admin 的菜单配置和 RBAC 逻辑。

## Goals / Non-Goals

**Goals:**
- 左侧固定导航栏，支持一级导航和可展开子菜单
- 当前路由高亮对应的导航项
- 子菜单自动展开（当前路径在子项中时）
- 页面从居中布局改为左右布局
- 移除各页面"← 返回"链接（由 sidebar 替代）

**Non-Goals:**
- 不修改 admin 或其他 app 的导航
- 不引入新的 npm 依赖
- 不修改后端、API、数据层
- 不做响应式/移动端适配（当前 crypto app 主要面向桌面）
- 不修改 shared/ui 组件库

## Decisions

| 决策 | 选型 | 替代方案 | 理由 |
|------|------|---------|------|
| 布局方式 | `App.tsx` 中 `<Sidebar> + <main>` | 独立 Layout 组件 | 当前结构简单，直接嵌入 App 层减少了抽象层级 |
| 导航实现 | `useLocation` + `useNavigate` | `NavLink` 组件 | 子菜单展开逻辑需要自定义状态管理，useLocation 更灵活 |
| 路由高亮 | `location.pathname.startsWith()` | 精确匹配 | 支持子路径自动高亮父菜单 |
| CSS | 独立 class + CSS 变量 | Tailwind utility | Sidebar 样式复用度低，独立 class 更易维护 |
| 子菜单展开 | `useState<Set<string>>` 追踪展开项 | 单一 `boolean` | 未来可能增加更多可展开菜单 |

## Risks / Trade-offs

- [低] **Sidebar 与 admin Sidebar 重复** — 两个 app 各自维护自己的导航组件。当前阶段各自独立是可接受的，未来如果统一 UI 体系可提取共享组件。
- [低] **`startsWith` 路径匹配可能误匹配** — 例如 `/scanner-old` 与 `/scanner`，但当前路由集合不存在此类冲突。
