# @hon/trading-agents/orchestrator

AI 编排层核心服务。基于 Fastify 的 HTTP 服务，负责协调 Scanner（策略扫描）和 Trading Engine（交易执行）的下游调用，为上层 AI Agent 提供统一工具接口。

## 快速开始

```bash
# 构建
pnpm --filter @hon/trading-agents/orchestrator build

# 开发模式（热重载）
pnpm orchestrator:dev

# 生产启动
pnpm orchestrator:start
```

### 配置

| 环境变量 | 默认值 | 说明 |
|----------|--------|------|
| `PORT` | `4000` | 服务端口 |
| `HOST` | `0.0.0.0` | 监听地址 |
| `SCANNER_URL` | `http://localhost:3000` | Scanner 服务地址 |
| `ORCHESTRATOR_API_KEY` | 无（开发模式跳过认证） | API Key 认证 |
| `TELEMETRY_SYSTEM_METRICS` | `false` | 是否启用系统指标采集 |

## API 概览

### 路由

| 方法 | 路径 | 认证 | 说明 |
|------|------|------|------|
| `GET` | `/health` | 无 | 健康检查 |
| `POST` | `/api/v1/scan` | 无 | 同步扫描（代理 Scanner） |
| `POST` | `/api/v1/scan/stream` | 无 | SSE 流式扫描（代理 Scanner） |
| `POST` | `/api/v1/order` | API Key | 执行交易（Phase 2.3 前返回 mock） |
| `GET` | `/api/v1/positions` | API Key | 查询持仓（Phase 2.3 前返回空数组） |

### 认证

交易相关路由（`/api/v1/order`、`/api/v1/positions`）受 API Key 保护：

- 请求时携带 `X-API-Key` 请求头
- 服务端通过 `ORCHESTRATOR_API_KEY` 环境变量配置
- 若环境变量未设置（开发模式），认证跳过，所有请求放行

### 下游客户端

| 客户端 | 目标服务 | 传输方式 |
|--------|----------|----------|
| `ScannerClient` | Scanner (`src/strategy-signal/scanner/`) | HTTP (fetch) |
| `TradingEngineStub` | Trading Engine (Phase 2.3) | HTTP (stub，待替换) |

## 关联文档

- [编排层基础设施规范](../../../openspec/specs/ai-orchestrator--server/spec.md)
- [系统架构总览](../../../openspec/specs/global/architecture-overview.md)
