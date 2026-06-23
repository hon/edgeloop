## Context

当前 crypto Scanner UI 的 App.tsx 直接在根组件中渲染 MarketSelector、RulePicker、ScanButton 和 ScanResult，没有路由体系。MarketSelector 只显示一个 OKX 按钮，没有切换价值。

## Goals / Non-Goals

**Goals:**
- 移除 MarketSelector 组件，简化 UI
- 引入 `react-router-dom`，为 `/scanner` 路径建立路由
- App 变为路由容器，Scanner 拆为独立页面组件
- 更新测试覆盖路由变化

**Non-Goals:**
- 不实现首页实际的其他内容（仅占位）
- 不修改 Dashboard 的逻辑或路由
- 不修改后端服务

## Decisions

### Decision 1: 路由结构

```
/           → 重定向到 /scanner
/scanner    → ScannerPage（原 Scanner 功能）
```

未来 `/` 首页可以展示其他内容（行情概览、持仓等），届时删除重定向。

### Decision 2: 组件拆分

| 旧结构 | 新结构 |
|--------|--------|
| `App.tsx` 直接渲染所有 Scanner 组件 | `App.tsx` 做 BrowserRouter + 路由 |
| — | `ScannerPage.tsx` 从 `App.tsx` 提取的页面组件 |
| — | `HomePage.tsx` 占位首页（+ 链接到 /scanner） |

### Decision 3: 依赖

新增 `react-router-dom` 到 `package.json`。

## Risks / Trade-offs

| 风险 | 缓解 |
|------|------|
| react-router-dom 增加约 14KB bundle 体积 | 标准 React 路由库，后续多页面是必然需求 |
| 现有测试需要重构 | App.test.tsx 需要包裹 MemoryRouter，新增 ScannerPage.test.tsx |
