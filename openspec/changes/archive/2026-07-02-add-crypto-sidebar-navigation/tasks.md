## 1. Sidebar 组件

- [x] 1.1 创建 `src/apps/crypto/web/src/components/Sidebar.tsx`：导航栏组件，包含导航项定义、useLocation 路由高亮、useState 子菜单展开/收起

## 2. 布局改造

- [x] 2.1 修改 `src/apps/crypto/web/src/App.tsx`：引入 Sidebar，包裹 `<div className="app-layout">` 左右布局
- [x] 2.2 修改 `src/apps/crypto/web/src/App.css`：新增 .app-layout / .sidebar / .sidebar-* / .app-content 样式，调整 .app 为弹性内容区

## 3. 清理返回链接

- [x] 3.1 移除 `TradingJournalPage.tsx` 顶部的"← 返回"链接
- [x] 3.2 移除 `TradingLedgerPage.tsx` 顶部的"← 返回"链接
- [x] 3.3 移除 `TradingHistoryPage.tsx` 顶部的"← 返回"链接

## 4. 验证

- [x] 4.1 构建通过：`pnpm --filter @hon/edgeloop/crypto-ui build`
- [x] 4.2 测试通过：`pnpm --filter @hon/edgeloop/crypto-ui run test`
