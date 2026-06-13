# @hon/trading-agents/scanner-ui

Scanner 前端界面。基于 React 19 + Vite 构建的 SPA，提供交易扫描的参数配置与结果展示界面。

## 快速开始

```bash
# 安装依赖
pnpm install

# 开发模式启动（需后端服务运行在 localhost:3000）
pnpm --filter @hon/trading-agents/scanner-ui dev

# 构建生产版本
pnpm --filter @hon/trading-agents/scanner-ui build

# 运行测试
pnpm --filter @hon/trading-agents/scanner-ui test
```

前端开发服务器默认运行在 `http://localhost:5173`，通过 `vite.config.ts` 配置代理到后端 `localhost:3000`。

## 组件概览

| 组件 | 说明 |
|------|------|
| `App` | 主应用入口，管理扫描状态机与生命周期 |
| `MarketSelector` | 数据源选择器（tickflow / OKX 等） |
| `RulePicker` | 规则选择器（从 `GET /api/rules` 加载可用规则列表） |
| `ScanButton` | 扫描触发按钮，含自动重试状态指示 |
| `ScanResult` | 扫描结果展示面板（进度、匹配列表、错误、重试） |

### API 层 (`src/api/scan.ts`)

| 函数 | 说明 |
|------|------|
| `fetchRules()` | 获取可用规则列表 |
| `scanAll(request)` | 执行全量扫描（POST `/api/scan-all`，Promise 模式） |
| `scanAllStream(request, handlers)` | 执行全量扫描（SSE 流式模式，实时推送进度与匹配结果） |
| `withRetry(fn, options?)` | 前端通用重试工具（指数退避） |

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
pnpm --filter @hon/trading-agents/scanner-ui test

# Watch 模式
pnpm --filter @hon/trading-agents/scanner-ui test:watch
```

## 关联文档

- [Scanner UI 设计规范](../../../../openspec/specs/apps--dashboard--scanner-ui/spec.md)
- [Scanner 后端服务规范](../../../../openspec/specs/strategy-signal--scanner/spec.md)
- [前端测试策略](../../../../openspec/specs/global/frontend-testing-strategy.md)
- [系统架构总览](../../../../openspec/specs/global/architecture-overview.md)
