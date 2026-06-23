## Why

数字货币 Scanner UI 上线后暴露出几个 UX 问题：(1) 仅有一个数据源（OKX）时"选择交易所"组件多余；(2) 需要 React Router 支持，当前首页即扫描器，但未来首页需要展示其他内容。这些问题影响用户体验和后续扩展。

## What Changes

1. **移除 MarketSelector 组件** — 删除交易所选择器，因为 MVP 阶段仅支持 OKX，选择器没有实际用途
2. **添加 React Router 路由** — 引入 `react-router-dom`，首页显示 Scanner，为后续添加其他页面预留路由结构
3. **更新测试** — 适配组件和路由变更的测试

## Capabilities

### New Capabilities

- `apps--crypto--scanner-ui`: 添加 URL 路由支持，Scanner 挂载在 `/scanner` 路径

### Modified Capabilities

- `apps--crypto--scanner-ui`: 移除 MarketSelector 组件需求，简化页面布局

## Impact

- `src/apps/crypto/web/` — 修改 App.tsx 移除 MarketSelector，添加 React Router
- `src/apps/crypto/web/` — 新增 layout 组件（AppShell），App.tsx 改为路由容器
- `src/apps/crypto/web/package.json` — 新增 `react-router-dom` 依赖
- 测试文件更新适配路由变化
