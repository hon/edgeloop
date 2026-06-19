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

### Admin 路由

| 方法 | 路径 | 认证 | 说明 |
|------|------|------|------|
| `POST` | `/api/v1/admin/sync/run` | API Key | 手动触发全量/增量同步 |
| `POST` | `/api/v1/admin/sync/run-stream` | API Key | SSE 流式同步（实时日志推送） |
| `POST` | `/api/v1/admin/sync/run-auto` | API Key | 触发自动同步模式 |
| `POST` | `/api/v1/admin/sync/pause` | API Key | 暂停当前同步（保存 checkpoint） |
| `GET` | `/api/v1/admin/sync/session` | API Key | 查询当前同步会话状态 |
| `GET` | `/api/v1/admin/sync/records` | API Key | 获取所有同步会话记录（支持前端 paused 匹配） |
| `GET` | `/api/v1/admin/sync/status` | API Key | 查询整体同步状态概览 |
| `GET` | `/api/v1/admin/sync/status/:exchange` | API Key | 查询指定数据源同步详情 |
| `GET` | `/api/v1/admin/sync/sources` | API Key | 列出已注册数据源 |
| `GET` | `/api/v1/admin/sync/config` | API Key | 读取当前同步配置 |
| `PUT` | `/api/v1/admin/sync/config` | API Key | 更新同步配置（原子写入 + 备份） |
| `POST` | `/api/v1/admin/sync/reset` | API Key | 重置指定会话同步状态 |
| `GET` | `/api/v1/admin/sync/logs` | API Key | 列出同步日志文件 |
| `GET` | `/api/v1/admin/sync/logs/:filename` | API Key | 查看日志文件尾部内容 |
| `GET` | `/api/v1/admin/sync/health` | API Key | sync-engine 专属健康检查（数据库连通性随 DB_KIND 自适应 + 配置文件可读性） |

### 认证

交易相关路由（`/api/v1/order`、`/api/v1/positions`）及所有 Admin 路由受 API Key 保护：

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
- [Admin 后台 — 数据同步管理设计规范](../../../openspec/specs/apps--admin--sync-management/spec.md)
- [系统架构总览](../../../openspec/specs/global/architecture-overview.md)
