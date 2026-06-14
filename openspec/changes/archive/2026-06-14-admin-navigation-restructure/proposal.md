## Why

Admin 后台目前的左侧导航是扁平的四项菜单（总览/同步/配置/日志），它们都属于"数据同步"功能域，缺乏层级组织。同时页面四周有浏览器默认 margin 造成的白边。需要重构导航结构为树形菜单，消除布局问题，为后续新增功能菜单打好基础。

## What Changes

- 新增全局 CSS reset 文件，消除 body 默认 margin 造成的页面四周白边
- 将扁平菜单重构为一级"数据同步"+ 三级子菜单（同步/配置/日志）的树形结构
- 菜单配置抽离为独立 TypeScript 文件（`menu-config.ts`），后续新增菜单只需编辑 JSON 配置
- Sidebar 组件重构，支持嵌套菜单渲染、展开/收起交互、子菜单缩进和激活态高亮
- App.tsx 路由逻辑适配新的页面标识映射

## Capabilities

### New Capabilities

无新增后端/API 能力。本次变更是纯 UI 布局改造，不涉及新的功能规格。设计文档已写入 `openspec/specs/apps--admin--navigation-restructure/spec.md`。

### Modified Capabilities

- `apps--admin--sync-management`: 导航结构变化（扁平 → 树形），页面标识 key 调整（`sync` → `sync-detail`, `sync-config`, `sync-logs`），菜单配置从硬编码改为 JSON 文件驱动

## Impact

- 限定在 `src/apps/admin/web/` 前端目录内
- 3 个文件修改：`App.tsx`、`Sidebar.tsx`、`main.tsx`
- 2 个文件新建：`index.css`、`menu-config.ts`
- 2 个测试文件更新：`Sidebar.test.tsx`、`App.test.tsx`
- 后端 API、页面内容组件（SyncOverview/ExchangeDetail/SyncConfig/SyncLogs）、Header 组件不受影响
