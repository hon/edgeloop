# Admin 后台 — 导航重构与布局优化设计规范

> 版本: v1 | 日期: 2026-06-14 | 状态: 草案

---

## Purpose

对 `src/apps/admin/web/` 的前端布局进行三项改进：

1. **CSS Reset** — 消除浏览器默认 `body { margin: 8px }` 导致的页面四周白边
2. **导航层级重构** — 将扁平的四项菜单（总览/同步/配置/日志）组织为"数据同步"一级菜单 + 子菜单的树形结构
3. **JSON 驱动菜单** — 将菜单配置抽离为独立配置文件，新增菜单只需编辑 JSON

### 1.1 范围

| 包含 | 不包含 |
|------|--------|
| 全局 CSS reset 文件新增 | 后端 API 变更 |
| Sidebar 组件重构（支持嵌套/展开/收起） | 页面组件内容修改 |
| 菜单配置文件 `menu-config.ts` 创建 | Header 组件功能修改 |
| App.tsx 路由逻辑适配 | 已有测试之外的 E2E 测试 |
| 现有测试更新 | 权限/动态菜单加载 |

---

## 2. 架构决策记录

### ADR-1: TypeScript 菜单配置 vs 纯 JSON 文件

| 项 | 决策 |
|----|------|
| 状态 | ✅ 确定 |
| 选择 | TypeScript 文件 (`menu-config.ts`) |
| 备选 | 纯 JSON 文件 (`public/menus.json` + 运行时 fetch) |
| 理由 | 1. 编译期类型安全 + IDE 自动补全 2. Admin 是打包应用，无热更新需求 3. 避免异步加载的复杂度 4. 与现有 NAV_ITEMS 常量模式一致，仅增加类型定义和嵌套结构 |

### ADR-2: 客户端路由方案

| 项 | 决策 |
|----|------|
| 状态 | ✅ 确定 |
| 选择 | 保持 React state 驱动（不引入 react-router） |
| 备选 | react-router v7 |
| 理由 | 1. 页面数量少，state 切换足够 2. 与现有实现一致 3. 减少依赖 4. 菜单 JSON 的 page 字段映射到 switch-case 即可 |

### ADR-3: CSS Reset 方式

| 项 | 决策 |
|----|------|
| 状态 | ✅ 确定 |
| 选择 | 独立的 `index.css` 文件，在 `main.tsx` 中 import |
| 备选 | CSS-in-JS、Tailwind reset、内联 style |
| 理由 | 1. 纯 CSS 无运行时开销 2. 与项目技术栈一致（无 CSS-in-JS 依赖）3. 全局 reset 适合独立文件管理 |

---

## 3. 菜单配置设计

### 3.1 类型定义

```typescript
/** 菜单项定义，支持递归嵌套子菜单 */
export interface MenuItem {
  /** 唯一标识，用于页面切换和激活态判断 */
  key: string
  /** 显示文本 */
  label: string
  /** 图标标识（当前使用 emoji，后续可换为 icon component） */
  icon?: string
  /** 对应的页面组件标识。有 children 时，点击父项导航到此页 */
  page: string
  /** 子菜单项（支持无限嵌套） */
  children?: MenuItem[]
}
```

### 3.2 菜单结构

```
数据同步 (key: data-sync, page: overview)
├── 同步 (key: sync, page: sync-detail)
├── 配置 (key: config, page: sync-config)
└── 日志 (key: logs, page: sync-logs)
```

对应 JSON 表示：

```typescript
export const MENU_CONFIG: MenuItem[] = [
  {
    key: 'data-sync',
    label: '数据同步',
    icon: '🔄',
    page: 'overview',
    children: [
      { key: 'sync', label: '同步', icon: '🔄', page: 'sync-detail' },
      { key: 'config', label: '配置', icon: '⚙️', page: 'sync-config' },
      { key: 'logs', label: '日志', icon: '📋', page: 'sync-logs' },
    ],
  },
]
```

### 3.3 页面标识映射

| Page Key | 对应组件 | 说明 |
|----------|----------|------|
| `overview` | `<SyncOverview />` | "数据同步"默认页 |
| `sync-detail` | `<ExchangeDetail />` | 同步详情 |
| `sync-config` | `<SyncConfig />` | 配置管理 |
| `sync-logs` | `<SyncLogs />` | 日志查看 |

---

## 4. 交互设计

### 4.1 导航交互

```
┌──────────────────────┐
│ ⚙️ 管理后台           │
│                      │
│ ▼ 🔄 数据同步        │  ← 展开状态，当前激活
│    🔄 同步           │  ← 子菜单，缩进显示
│    ⚙️ 配置           │
│    📋 日志           │
└──────────────────────┘
```

行为规则：

| 操作 | 行为 |
|------|------|
| 点击一级菜单 | 导航到其 `page` 对应的页面 + 切换展开/收起状态 |
| 点击二级菜单 | 导航到对应页面，父菜单保持展开 |
| 激活状态 | 当前页面所在菜单项高亮（背景色 + 右边框） |
| 展开图标 | `▶` 收起状态 / `▼` 展开状态 |

### 4.2 默认状态

- 首次加载时，"数据同步"菜单默认为**展开**状态
- 默认选中"数据同步"（即 `overview` 页面）
- 子菜单不默认选中任何项

### 4.3 页面标题联动

Header 根据当前 `page` key，从 `PAGE_TITLES` 映射表获取标题：

| Active Page Key | Header 标题 |
|-----------------|-------------|
| `overview` | "数据同步" |
| `sync-detail` | "同步详情" |
| `sync-config` | "配置管理" |
| `sync-logs` | "日志查看" |

---

## 5. 组件改动

### 5.1 新增文件

| 文件 | 职责 |
|------|------|
| `src/index.css` | 全局 CSS reset（box-sizing、body margin、font-family） |

### 5.2 修改文件

| 文件 | 改动内容 |
|------|----------|
| `src/menu-config.ts` | **新建** — 菜单配置、MenuItem 类型、PAGE_TITLES 映射 |
| `src/components/layout/Sidebar.tsx` | **重构** — 接受 `MenuItem[]` 树形结构，支持嵌套渲染和展开/收起 |
| `src/App.tsx` | **适配** — 引入 `MENU_CONFIG` 替代 `NAV_ITEMS`，更新页面路由和标题映射 |
| `src/main.tsx` | **小改** — 新增 `import './index.css'` |
| `src/components/layout/Sidebar.test.tsx` | **更新** — 适配新 Props 和嵌套菜单交互 |
| `src/App.test.tsx` | **更新** — 适配新的页面标识和导航路径 |
| `index.html` | **不变** — body margin 由 CSS reset 处理 |

### 5.3 不需要改的文件

- `Header.tsx` — Props 不变，仅标题文本通过映射调整
- `SyncOverview.tsx`、`ExchangeDetail.tsx`、`SyncConfig.tsx`、`SyncLogs.tsx` — 页面组件内容不改
- `api/sync.ts` — API 层不改
- `types.ts` — 不移入 MenuItem 类型（保留与 API 相关的类型）
- `vite.config.ts` — 构建配置不改

---

## 6. Sidebar 重构设计

### 6.1 接口变化

**当前：**
```typescript
interface SidebarProps {
  items: NavItem[]           // 扁平数组
  activeKey: string
  onNavigate: (key: string) => void
}
```

**改为：**
```typescript
interface SidebarProps {
  items: MenuItem[]          // 树形结构
  activeKey: string
  onNavigate: (pageKey: string) => void
}
```

### 6.2 内部状态

Sidebar 组件内部维护展开状态：

```typescript
// 展开的父菜单 key 集合
const [expandedKeys, setExpandedKeys] = useState<Set<string>>(/* 默认展开第一个 */)
```

展开/收起仅影响子菜单的显示与隐藏，不影响激活状态。

### 6.3 渲染逻辑

```typescript
// 伪代码
function renderMenuItems(items: MenuItem[], depth: number) {
  return items.map(item => (
    <>
      {/* 一级及以上菜单项 */}
      <MenuItemRow
        key={item.key}
        item={item}
        depth={depth}
        isActive={item.key === activeKey}
        isExpanded={expandedKeys.has(item.key)}
        hasChildren={!!item.children?.length}
        onClick={() => {
          onNavigate(item.page)       // 导航到 page
          if (item.children) toggleExpanded(item.key)  // 切换展开
        }}
      />
      {/* 子菜单（展开时渲染） */}
      {item.children && expandedKeys.has(item.key) && (
        <div style={submenuStyle}>
          {renderMenuItems(item.children, depth + 1)}
        </div>
      )}
    </>
  ))
}
```

### 6.4 样式

- 子菜单缩进：通过 `paddingLeft` 递增实现（每级 +16px）
- 展开/收起图标：在一级菜单前显示 `▶` / `▼`
- 激活高亮：当前 `page` 所在菜单项使用 `activeItem` 样式

---

## 7. 实现任务

| # | 任务 | 预估算 | 依赖 |
|---|------|--------|------|
| 1 | 新建 `src/index.css` — 全局 CSS reset | 0.1h | 无 |
| 2 | 修改 `src/main.tsx` — 引入 index.css | 0.1h | 任务 1 |
| 3 | 新建 `src/menu-config.ts` — 菜单配置 + 类型 + 标题映射 | 0.3h | 无 |
| 4 | 重构 `Sidebar.tsx` — 支持树形菜单、展开/收起 | 0.8h | 任务 3 |
| 5 | 适配 `App.tsx` — 引入 MENU_CONFIG，更新路由/标题逻辑 | 0.5h | 任务 3, 4 |
| 6 | 更新 `Sidebar.test.tsx` — 适配新接口和交互 | 0.3h | 任务 4 |
| 7 | 更新 `App.test.tsx` — 适配新导航路径 | 0.3h | 任务 5 |
| 8 | 验证：运行全量测试确认通过 | 0.2h | 任务 1-7 |

**总计预估：2.6h**

---

## 8. 测试策略

| 测试层级 | 覆盖内容 |
|----------|----------|
| Sidebar 单组件测试 | 渲染树形菜单、展开/收起交互、子菜单点击、激活态传递 |
| App 集成测试 | 导航到各页面、页面内容正确渲染、标题联动 |
| 手动验证 | body margin 消失、浏览器全屏无白边 |

---

## 9. 未包含（后续迭代）

- 动态菜单加载（从后端获取菜单配置）
- 图标组件替换 emoji
- 菜单拖拽排序
- 权限控制的菜单显隐
- 面包屑导航
- 响应式/移动端适配

---

## Requirements

### Requirement: 树形导航菜单交互

Admin 侧边栏 SHALL 由 `MENU_CONFIG` 渲染树形菜单：点击一级菜单导航到其 `page` 并切换展开/收起状态，点击二级菜单导航到对应页面且父菜单保持展开；当前页面所在菜单项 SHALL 高亮。首次加载时 SHALL 默认展开"数据同步"菜单并选中 `overview` 页面。Header 标题 SHALL 根据当前 `page` 从 `PAGE_TITLES` 映射获取。

#### Scenario: 点击一级菜单
- **WHEN** 管理员点击"数据同步"一级菜单
- **THEN** 页面导航到 `overview` 并切换菜单展开/收起状态

#### Scenario: 点击子菜单
- **WHEN** 管理员点击"配置"子菜单
- **THEN** 页面导航到 `sync-config`，父菜单保持展开，Header 显示"配置管理"

### Requirement: 菜单配置数据驱动

菜单结构 SHALL 定义在独立配置文件 `menu-config.ts` 的 `MENU_CONFIG: MenuItem[]` 中，`MenuItem` SHALL 支持通过 `children` 无限嵌套；新增菜单项 SHALL 只需编辑该配置并映射 `page` 到对应组件。

#### Scenario: 新增菜单项
- **WHEN** 在 `MENU_CONFIG` 中为父菜单添加带 `children` 的新项并补充对应页面映射
- **THEN** Sidebar 渲染新菜单项且可导航到对应页面

### Requirement: 页面全局样式重置

Admin 前端 SHALL 引入独立的全局 CSS reset 文件以消除浏览器默认 `body { margin: 8px }` 造成的页面白边。

#### Scenario: 渲染页面
- **WHEN** Admin 前端挂载
- **THEN** body 默认 margin 被重置为 0，页面四周无白边

## 10. 关联文档

- [Admin 后台 — 数据同步管理设计规范](../apps--admin--sync-management/spec.md)
- [系统架构总览](../global/architecture-overview.md)
