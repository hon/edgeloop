# @hon/edgeloop-a-shares-ui

A 股市场 Scanner 前端界面。基于 React 19 + Vite 构建的 SPA，专注于 A 股市场的技术指标扫描需求。

## 快速开始

```bash
# 安装依赖
pnpm install

# 开发模式启动（需后端服务运行在 localhost:3000）
pnpm --filter @hon/edgeloop-a-shares-ui dev

# 构建生产版本
pnpm --filter @hon/edgeloop-a-shares-ui build

# 运行测试
pnpm --filter @hon/edgeloop-a-shares-ui test
```

前端开发服务器运行在 `http://localhost:5175`，通过 `vite.config.ts` 配置代理到后端 `localhost:3000`。

## 组件概览

| 组件 | 说明 |
|------|------|
| `App` | 应用根入口（BrowserRouter + 路由表）；扫描状态机位于 ScannerPage |
| `IntervalPicker` | A 股 K 线周期选择器（`1h`/`1D`/`1W`，与 PYTDX 数据源能力对齐） |
| `RulePicker` | 规则选择器（从 `GET /api/rules` 加载可用规则列表） |
| `ScanButton` | 扫描触发按钮，含自动重试状态指示 |
| `ScanResult` | 扫描结果展示面板（进度、匹配列表、错误、重试） |

### API 层 (`src/api/scan.ts`)

| 函数 | 说明 |
|------|------|
| `fetchRules()` | 获取可用规则列表 |
| `scanAll(request)` | 执行全量扫描（POST `/api/scan-all`，Promise 模式） |
| `scanAllStream(request, handlers)` | 执行全量扫描（SSE 流式模式，实时推送进度与匹配结果） |

## 测试

测试使用 Vitest + jsdom + MSW（Mock Service Worker）。

```bash
# 运行所有测试
pnpm --filter @hon/edgeloop-a-shares-ui test

# Watch 模式
pnpm --filter @hon/edgeloop-a-shares-ui test:watch
```

## 关联文档

- [A 股 Scanner UI 设计规范](../../../../openspec/changes/archive/2026-06-27-add-a-shares-scanner-app/specs/apps--a-shares--scanner-ui/spec.md)
- [Scanner 后端服务规范](../../../../openspec/specs/services--scanner/spec.md)
- [系统架构总览 v10](../../../../openspec/specs/global/architecture-overview.md)
