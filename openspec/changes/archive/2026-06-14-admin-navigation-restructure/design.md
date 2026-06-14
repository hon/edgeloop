## Context

Admin 后台 (`src/apps/admin/web/`) 目前使用扁平导航：总览、同步、配置、日志四项并列。这些功能实际上全部属于"数据同步"领域。同时页面缺少 CSS reset，浏览器默认 `body { margin: 8px }` 导致全屏布局四周有白边。

需要一个可持续的菜单方案——当前仅 4 项，后续可能新增系统监控、用户管理等功能。菜单配置应可扩展。

## Goals / Non-Goals

**Goals:**
- 消除页面四周的浏览器默认 margin 白边
- 将导航重构为"数据同步（一级）→ 同步、配置、日志（子菜单）"的树形结构
- 菜单定义抽离为独立配置文件，新增菜单只需编辑 JSON
- 所有改动控制在 `src/apps/admin/web/` 范围内

**Non-Goals:**
- 不改后端 API、页面组件内容、Header 组件
- 不引入 react-router 或第三方路由库
- 不做动态菜单加载（从后端获取）
- 不涉及权限控制的菜单显隐

## Decisions

### DEC-1: TypeScript 文件驱动菜单 vs 纯 JSON 文件

| 选型 | 方案 |
|------|------|
| 选择 | TypeScript 文件 (`menu-config.ts`) |
| 备选 | 纯 JSON (`public/menus.json` + fetch) |
| 理由 | 编译期类型安全 + IDE 自动补全；Admin 是打包应用无热更新需求；避免异步加载复杂度。与现有 `NAV_ITEMS` 常量模式一致，仅增加类型定义和嵌套结构 |

### DEC-2: 页面路由方案

| 选型 | 方案 |
|------|------|
| 选择 | 保持 React state 切换（不引入 react-router） |
| 备选 | react-router v7 / TanStack Router |
| 理由 | 页面数量少（目前 4 个），state 切换足够。菜单配置的 `page` 字段通过 switch-case 映射到组件即可。减少不必要的依赖 |

### DEC-3: CSS Reset 方式

| 选型 | 方案 |
|------|------|
| 选择 | 独立 `index.css` 文件，在 `main.tsx` 中 import |
| 备选 | CSS-in-JS、Tailwind、内联 style |
| 理由 | 纯 CSS 零运行时开销；与项目当前风格一致（无 CSS-in-JS）；全局 reset 适合独立文件管理 |

### DEC-4: Sidebar 展开状态管理

| 选型 | 方案 |
|------|------|
| 选择 | Sidebar 内部用 `useState<Set<string>>` 管理展开 key 集合 |
| 备选 | 提升到 App 组件、使用 context |
| 理由 | 展开状态是 Sidebar 独有的 UI 状态，无需外部知道。Set 结构适合 O(1) 查询和切换。默认展开第一个一级菜单 |

### DEC-5: 页面标识（page key）设计

| 选型 | 方案 |
|------|------|
| 选择 | 使用语义化字符串（`overview`, `sync-detail`, `sync-config`, `sync-logs`） |
| 备选 | 使用 URL path、数字 ID |
| 理由 | 语义化字符串在 switch-case 中一目了然；不与 URL 绑定（当前无路由）；与现有 `PageKey` 模式一致 |

## Risks / Trade-offs

- **[低风险] 页面标识变更** — 之前 `sync` → 现在 `sync-detail` 等。现有测试已覆盖导航路径，更新测试即可。
- **[低风险] Sidebar 交互复杂度增加** — 从扁平列表变为树形菜单，增加了展开/收起逻辑。通过组件内部状态管理隔离复杂度，不泄露到外部。
- **[无风险] 零后端影响** — 所有改动在前端，后端 API 和页面组件内容均不涉及。
