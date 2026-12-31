# @hon/edgeloop-orchestrator

AI 编排层核心服务。基于 Fastify 的 HTTP 服务，负责协调 Scanner（策略扫描）和 Trading Engine（交易执行）的下游调用，为上层 AI Agent 提供统一工具接口。

## 快速开始

```bash
# 构建
pnpm --filter @hon/edgeloop-orchestrator build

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
| `JWT_SECRET` | 无（开发模式免认证） | JWT 签名密钥。未设置时注入 `dev-user` admin 身份 |
| `TELEMETRY_SYSTEM_METRICS` | `false` | 是否启用系统指标采集 |
| `ORCHESTRATOR_URL` | `http://localhost:4000` | 编排层自身地址（供下游服务如 Scanner 调用；生产环境必须设为 HTTPS） |
| `DATABASE_URL` | 无（**必需**，缺失则启动失败） | 编排层 PostgreSQL 连接串；源码不含默认凭据回退，需在 `.env` 或环境变量中提供 |

## API 概览

### 路由

| 方法 | 路径 | 认证 | 说明 |
|------|------|------|------|
| `GET` | `/health` | 无 | 健康检查 |
| `GET` | `/health` | 无 | 健康检查 |
| `POST` | `/api/v1/scan` | 无 | 同步扫描（代理 Scanner） |
| `POST` | `/api/v1/scan/stream` | 无 | SSE 流式扫描（代理 Scanner） |
| `GET` | `/api/v1/market/symbols` | 无 | 查询指定数据源下的可用标的列表 |
| `POST` | `/api/v1/order` | Bearer JWT | 执行交易（Phase 2.3 前返回 mock） |
| `GET` | `/api/v1/positions` | Bearer JWT | 查询持仓（Phase 2.3 前返回空数组） |
| `GET` | `/api/v1/market/symbols` | 无 | 查询指定数据源下的可用标的列表 |

### Auth 路由

| 方法 | 路径 | 认证 | 说明 |
|------|------|------|------|
| `POST` | `/auth/login` | 无 | 登录，返回 `{ token, user }` |
| `GET` | `/auth/me` | Bearer JWT | 获取当前用户信息 |
| `POST` | `/auth/logout` | Bearer JWT | 登出（客户端丢弃 token，返回 204） |

### Admin 路由

| 方法 | 路径 | 认证 | 说明 |
|------|------|------|------|
| `GET` | `/admin/users` | Bearer JWT + admin | 查询所有用户 |
| `POST` | `/admin/users` | Bearer JWT + admin | 创建用户 |
| `PUT` | `/admin/users/:id` | Bearer JWT + admin | 更新用户字段 |
| `DELETE` | `/admin/users/:id` | Bearer JWT + admin | 软删除用户（is_active=false） |
| `POST` | `/api/v1/admin/sync/run` | Bearer JWT | 手动触发全量/增量同步 |
| `POST` | `/api/v1/admin/sync/run-stream` | Bearer JWT | SSE 流式同步（实时日志推送） |
| `POST` | `/api/v1/admin/sync/run-auto` | Bearer JWT | 触发自动同步模式 |
| `POST` | `/api/v1/admin/sync/pause` | Bearer JWT | 暂停当前同步（保存 checkpoint） |
| `GET` | `/api/v1/admin/sync/session` | Bearer JWT | 查询当前同步会话状态 |
| `GET` | `/api/v1/admin/sync/records` | Bearer JWT | 获取所有同步会话记录 |
| `GET` | `/api/v1/admin/sync/status` | Bearer JWT | 查询整体同步状态概览 |
| `GET` | `/api/v1/admin/sync/status/:exchange` | Bearer JWT | 查询指定数据源同步详情 |
| `GET` | `/api/v1/admin/sync/sources` | Bearer JWT | 列出已注册数据源 |
| `GET` | `/api/v1/admin/sync/config` | Bearer JWT | 读取当前同步配置 |
| `PUT` | `/api/v1/admin/sync/config` | Bearer JWT | 更新同步配置（原子写入 + 备份） |
| `POST` | `/api/v1/admin/sync/reset` | Bearer JWT | 重置指定会话同步状态 |
| `GET` | `/api/v1/admin/sync/logs` | Bearer JWT | 列出同步日志文件 |
| `GET` | `/api/v1/admin/sync/logs/:filename` | Bearer JWT | 查看日志文件尾部内容 |
| `GET` | `/api/v1/admin/sync/health` | Bearer JWT | sync-engine 专属健康检查 |

### 认证

编排层使用 **Bearer JWT** 认证。认证流程：

1. **登录**: `POST /auth/login` 提交用户名/密码，获取 JWT token
2. **请求**: 在所有受保护路由的 `Authorization` 头中携带 `Bearer <token>`
3. **中间件**: `requireAuth` 解析 token 并注入 `request.user`；`requireRole()` 工厂函数进行角色校验

**兼容模式**：若 `JWT_SECRET` 环境变量未设置（非生产环境），自动注入 `{ userId: 'dev-user', role: 'admin' }` 身份，免认证放行。

### 下游客户端

| 客户端 | 目标服务 | 传输方式 |
|--------|----------|----------|
| `ScannerClient` | Scanner (`src/apps/scanner/`) | HTTP (fetch) |
| `TradingEngineStub` | Trading Engine (Phase 2.3) | HTTP (stub，待替换) |

Orchestrator 同时向上游应用（Scanner/Dashboard）提供**市场数据查询 API**（`GET /api/v1/market/symbols`），作为 apps 层访问行情数据的统一入口，避免 apps 直接依赖 `market-interface` 层。

## 关联文档

- [编排层基础设施规范](../../../openspec/specs/ai-orchestrator--server/spec.md)
- [编排层市场标的查询 API 规范](../../../openspec/specs/ai-orchestrator--server--market-symbols/spec.md)
- [JWT 认证与用户管理规范](../../../openspec/changes/archive/2026-06-28-add-orchestrator-user-auth/specs/ai-orchestrator--server--auth/spec.md)
- [Admin 后台 — 数据同步管理设计规范](../../../openspec/specs/apps--admin--sync-management/spec.md)
- [系统架构总览](../../../openspec/specs/global/architecture-overview.md)
