## Context

当前系统的数据同步操作完全依赖 CLI (`cli.ts`) 和手动编辑配置文件。管理员需要一种浏览器界面的方式来执行同步操作、监控状态、管理配置和排查日志。本项目在 orchestrator 层新增管理面 API，并创建独立的 Admin Web 前端，遵循架构文档的分层约束：`apps → ai-orchestrator → data-storage`。

**当前技术栈基线：**
- Orchestrator: Fastify + TypeScript，端口 4000，已有 scan/engine 路由和 `requireAuth` 中间件
- Sync-engine: 纯 Node.js 库，提供 `SyncManager`（同步执行）、`SyncStateManager`（状态追踪）、`DuckDBWriter`（数据写入）、`loadConfig()`（配置加载）
- Scanner UI: Vite + React 19 + TypeScript，可作为 Admin UI 的工程模板

## Goals / Non-Goals

**Goals:**
- 管理员可通过浏览器完成同步操作、状态监控、配置管理、日志查看
- API 端点通过 API Key 鉴权（复用现有 `requireAuth`），安全可靠
- orchestrator 与 sync-engine 同进程通信（TypeScript import，零序列化开销）
- Admin 前端独立构建，orchestrator 通过 `@fastify/static` 托管
- 实现规范见 `openspec/specs/apps--admin--sync-management/spec.md`

**Non-Goals:**
- 用户管理（登录/注册/权限）— 后续迭代
- WebSocket 实时推送 — 后续迭代
- 历史同步趋势图 — 后续迭代
- scanner 架构重构 — 本 spec 范围外（ADR-5）

## Decisions

### ADR-1: Admin 放在 `src/apps/admin/`（应用层）

| 选择 | 理由 |
|------|------|
| `src/apps/admin/` | Admin 的使用者是"管理员"（仍是用户），遵循架构文档 §5 分层规则。与 `src/apps/dashboard/` 同级 |
| 备选：新增 `src/management/` 层 | 增加分层复杂度，且 admin 本质是面向用户的交互应用 |

### ADR-2: orchestrator ↔ sync-engine 使用直接 import（非 gRPC）

| 选择 | 理由 |
|------|------|
| TypeScript import 同进程调用 | 两者同为 TypeScript，无需序列化；与架构文档 §11 Phase 2 原则一致："先跑通最小端到端链路" |
| 备选：gRPC 独立进程 | 无跨语言需求时增加不必要的序列化/进程管理开销；`shared/proto/` 的 buf 工具链尚未完成 |

### ADR-3: 分层调用链

```
src/apps/admin/web/          ← React SPA（管理员界面）
        │ HTTP
src/ai-orchestrator/server/  ← 新增管理面路由
        │ import（同进程）
src/data-storage/sync-engine/ ← 同步引擎（纯 Node 库）
```

遵循架构文档 §5 静态依赖方向：`apps → ai-orchestrator → data-storage`

### ADR-4: Admin UI 由 orchestrator 托管

| 选择 | 理由 |
|------|------|
| orchestrator 通过 `@fastify/static` 托管 | 与 scanner UI 部署模式一致，单服务部署无需额外运维 |
| 备选：独立部署 / Nginx | 增加运维复杂度，违背 Phase 2 "最小可用"原则 |

### ADR-5: scanner 保持现状

scanner 继续以独立 HTTP 服务运行，orchestrator 通过 HTTP proxy 调用。本 spec 范围仅针对 admin + sync-engine 链路。

### ADR-6: SyncManager 每次请求新建实例 + 并发锁

Phase 2 策略：每次 HTTP 请求创建新的 `SyncManager` 实例（读写同一份 state/config/db 文件），后端通过内存锁（`running` 标志位）保证同时只有一个同步在执行，并发请求返回 409 Conflict。后续 Phase 3 可升级为单例长生命周期 Manager。

### ADR-7: 配置生效策略

配置变更后下一次同步请求生效（每次请求创建新的 `SyncManager`，读取最新配置文件），无需重启服务。

## Risks / Trade-offs

| Risk | Mitigation |
|------|-----------|
| 同步引擎执行时间长（数分钟），HTTP 请求超时 | sync-engine 的 `run()` / `runAuto()` 为 async，Fastify 默认无请求超时，由 sync-engine 内部超时控制。同步操作路由使用 `async/await` 等待完成 |
| 后端在同步时崩溃导致状态不一致 | `SyncStateManager` 每次更新后调用 `save()`，状态持久化到磁盘。崩溃后重启从上次保存的状态继续 |
| 配置文件写入期间崩溃导致损坏 | `PUT /admin/sync/config` 使用临时文件 + `rename` 原子写入，写入前备份原文件为 `.bak` |
| 日志文件路径遍历攻击 | `GET /admin/sync/logs/:filename` 对文件名做白名单校验 + 路径 contains 检查，确保结果在 `logs/` 目录内 |
| Admin UI 构建产物与 orchestrator 版本不匹配 | Admin 前端构建输出到固定目录（如 `dist/admin/`），orchestrator 启动时加载。版本一致性由 monorepo 构建过程保证 |

## Migration Plan

本变更为纯新增功能，无迁移步骤：
1. 创建 admin 前端项目 → `vite build` 输出到 `dist/admin/`
2. orchestrator 启动时注册数据源工厂 → 初始化 DuckDB → 注册 admin 路由 → 托管静态文件
3. 部署后管理员访问 `http://<host>:4000/admin` 即进入后台

回滚：回退到变更前的 `main` 分支即可，admin 路由和数据不影响现有 scan/engine 功能。
