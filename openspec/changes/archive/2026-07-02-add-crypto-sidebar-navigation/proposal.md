## Why

数字货币 Scanner 应用目前各页面独立运行，没有全局导航机制。每个页面顶部靠"← 返回"链接跳转，页面一多导航效率低、体验割裂。需要引入左侧导航栏统一页面切换。

## What Changes

- 新增左侧导航栏（Sidebar 组件），固定在页面左侧
- 页面整体从单列居中布局改为左右布局（sidebar + content）
- 导航项：首页、扫描器、交易记录（可展开子项：新增/历史）
- 移除各页面顶部的"← 返回"链接（由 sidebar 替代导航功能）

## Capabilities

### New Capabilities
- `apps--crypto--sidebar-navigation`: 数字货币应用的侧边导航栏，支持一级菜单和可展开子菜单、当前路由高亮

### Modified Capabilities

无。均为新增，不修改现有 spec 行为。

## Impact

仅涉及 `src/apps/crypto/web/` 前端代码：
- 新增 `components/Sidebar.tsx` 导航栏组件
- 修改 `App.tsx` 引入左右布局
- 修改 `App.css` 添加布局样式
- 修改 3 个页面移除重复的返回链接

不涉及 API、后端服务、数据层、共享包。
