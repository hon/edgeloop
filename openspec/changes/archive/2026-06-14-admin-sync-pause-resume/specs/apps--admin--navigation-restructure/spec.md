# Admin 后台 — 导航重构与布局优化 — Delta 变更

## MODIFIED Requirements

### ADR-2: 客户端路由方案

更新为：

| 项 | 决策 |
|----|------|
| 状态 | ✅ 已更新 |
| 选择 | HashRouter (`react-router-dom`) |
| 备选 | 保持 React state 驱动 |
| 理由 | 1. 页面数量虽少但 URL 不随页面变化，无法通过 URL 定位到具体页面 2. HashRouter 无需服务端配置，适用于 admin SPA 3. 用户通过 URL 可直接访问某个页面 |

### MenuItem 增加 path 字段

```typescript
export interface MenuItem {
  key: string
  label: string
  icon?: string
  page: string
  path: string    // 新增：对应的 URL path，格式如 "/sync"
  children?: MenuItem[]
}
```

### 页面标识 → URL Path 映射

新增 `PATH_TO_PAGE` 映射表：

| URL Path | Page Key |
|----------|----------|
| `/overview` | `overview` |
| `/sync` | `sync-detail` |
| `/config` | `sync-config` |
| `/logs` | `sync-logs` |

### 导航行为变化

| 操作 | 行为 |
|------|------|
| 点击菜单项 | App.tsx 调用 `navigate(item.path)` 改变 URL |
| 直接访问 URL | HashRouter 解析当前 hash，匹配 `PATH_TO_PAGE` 渲染对应组件 |
| 无效 URL | 自动重定向到 `/overview` |

## ADDED Requirements

### Requirement: 使用 HashRouter

主应用入口 SHALL 使用 `<HashRouter>` 包裹 `<App />`，使 URL hash 驱动页面切换。

#### Scenario: 通过 URL 直接访问同步页面

- **WHEN** 用户访问 `http://localhost:5174/admin/#/sync`
- **THEN** 页面渲染 ExchangeDetail 同步面板
- **THEN** URL 显示 `http://localhost:5174/admin/#/sync`

#### Scenario: 点击导航菜单 URL 随之变化

- **WHEN** 用户点击菜单"配置"
- **THEN** URL 变为 `http://localhost:5174/admin/#/config`
- **THEN** 页面渲染 SyncConfig 配置面板
