# @hon/edgeloop/crypto-ui

数字货币 Scanner 前端界面。基于 React 19 + Vite 构建的 SPA，专注于加密货币市场的扫描需求。

## 快速开始

```bash
# 安装依赖
pnpm install

# 开发模式启动（需后端服务运行在 localhost:3000）
pnpm --filter @hon/edgeloop/crypto-ui dev

# 构建生产版本
pnpm --filter @hon/edgeloop/crypto-ui build

# 运行测试
pnpm --filter @hon/edgeloop/crypto-ui test
```

前端开发服务器默认运行在 `http://localhost:5174`，通过 `vite.config.ts` 配置代理到后端 `localhost:3000`。

## 组件概览

### Scanner

| 组件 | 说明 |
|------|------|
| `App` | 主应用入口，管理扫描状态机与生命周期 |
| `MarketSelector` | 交易所选择器（MVP 阶段默认 OKX 永续合约） |
| `RulePicker` | 规则选择器（从 `GET /api/rules` 加载可用规则列表） |
| `ScanButton` | 扫描触发按钮，含自动重试状态指示 |
| `ScanResult` | 扫描结果展示面板（进度、匹配列表、错误、重试） |

### 布局

| 组件 | 说明 |
|------|------|
| `Sidebar` | 左侧导航栏（一级菜单 + 可展开子菜单，当前路由高亮） |

### 交易日志

| 组件 | 说明 |
|------|------|
| `TradingJournalPage` | 交易统计看板（指标卡、盈亏走势图、品种分布饼图、持仓 TOP） |
| `TradingLedgerPage` | 交易台账（当月明细 Grid + 末尾行直接录入） |
| `TradingHistoryPage` | 历史交易记录（搜索、方向筛选、分页表格） |

### API 层 (`src/api/scan.ts`)

| 函数 | 说明 |
|------|------|
| `fetchRules()` | 获取可用规则列表 |
| `scanAll(request)` | 执行全量扫描（POST `/api/scan-all`，Promise 模式） |
| `scanAllStream(request, handlers)` | 执行全量扫描（SSE 流式模式，实时推送进度与匹配结果） |
| `withRetry(fn, options?)` | 前端通用重试工具（指数退避） |

### 鉴权模块 (`src/auth/token.ts`)

| 函数 | 说明 |
|------|------|
| `authHeaders()` | 返回 `{ Authorization: 'Bearer <token>' }`；未登录（dev 兼容模式）返回 `{}`。`strategies-api.ts` / `pretrade-api.ts` 的所有 fetch 均通过它注入 JWT |
| `getToken()` / `setToken()` / `clearToken()` | localStorage 中 JWT 的读写与登出清除 |
| `isAuthenticated()` / `getUserRole()` | 登录态判断与角色解码（仅前端展示，签名校验由服务端完成） |

### Hooks (`src/hooks/useApiCall.ts`)

| Hook | 说明 |
|------|------|
| `useApiCall(fetcher, config)` | 管理异步 API 调用的 loading / autoRetry / error / manualRetry 状态机 |

## 测试

测试使用 Vitest + jsdom + MSW（Mock Service Worker）：
- API 层测试：验证请求/响应处理、重试逻辑
- 组件测试：各组件渲染与交互
- 集成测试：App 整体流程（选择规则 → 点击扫描 → 匹配结果或错误处理）

```bash
# 运行所有测试
pnpm --filter @hon/edgeloop/crypto-ui test

# Watch 模式
pnpm --filter @hon/edgeloop/crypto-ui test:watch
```

## 关联文档

- [数字货币 Scanner UI 设计规范](../../../../openspec/changes/create-crypto-scanner-app/specs/apps--crypto--scanner-ui/spec.md)
- [Scanner 后端服务规范](../../../../openspec/specs/services--scanner/spec.md)
- [交易日志页面规范](../../../../openspec/changes/add-trading-journal-pages/specs/apps--crypto--trading-journal--dashboard.md)
- [交易台账规范](../../../../openspec/changes/add-trading-journal-pages/specs/apps--crypto--trading-journal--ledger.md)
- [历史交易记录规范](../../../../openspec/changes/add-trading-journal-pages/specs/apps--crypto--trading-journal--history.md)
- [侧边导航栏规范](../../../../openspec/changes/add-crypto-sidebar-navigation/specs/apps--crypto--sidebar-navigation/spec.md)
- [系统架构总览](../../../../openspec/specs/global/architecture-overview.md)
