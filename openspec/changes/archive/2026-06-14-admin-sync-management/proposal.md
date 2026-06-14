## Why

当前系统的数据同步管理（K 线历史回填、增量更新、配置变更）完全依赖 CLI 和配置文件手动操作，管理员无法通过浏览器界面实时查看同步状态、触发同步、编辑配置或排查日志。这增加了运维门槛，也缺乏对同步进度的可视化感知。本项目需要为管理员提供一个 Web 后台界面，首期聚焦数据同步管理。

## What Changes

- **新增 `src/apps/admin/web/`** — 面向管理员的 React SPA 后台界面，提供同步总览、详情、配置编辑、日志查看四个功能页面
- **新增 `src/ai-orchestrator/server/src/routes/admin.ts`** — 编排层管理面路由，提供 14 个 REST API 端点（同步操作、状态查询、配置管理、运维操作），经 `requireAuth` 中间件鉴权
- **增强 `src/data-storage/sync-engine/`** — 为 `SyncManager` 新增 `getRegisteredSources()` 公开方法；为 `SyncStateManager` 新增聚合查询能力；新增文件日志写入模块
- **新增 orchestrator 启动时的同步引擎初始化** — 在 orchestrator 启动阶段注册数据源工厂、初始化 DuckDB 连接
- **静态文件托管** — orchestrator 通过 `@fastify/static` 托管 admin 前端构建产物

## Capabilities

### New Capabilities

- `apps--admin--sync-management`: Admin 后台数据同步管理 — 包含前端 UI（React SPA：总览/详情/配置/日志页面）、后端 API（orchestrator 管理面路由）、sync-engine 增强（公开 API / 日志 / 聚合查询）。完整设计规范见 `openspec/specs/apps--admin--sync-management/spec.md`。

### Modified Capabilities

_无。本次变更全部为新增能力，不修改已有 spec 的需求。_

## Impact

| 影响范围 | 详情 |
|---------|------|
| `src/apps/admin/` (新增) | 全新 React + Vite + TypeScript 项目，约 12 个源文件 |
| `src/ai-orchestrator/server/` (修改) | 新增 `routes/admin.ts`（~300 行），`index.ts` 增加注册和初始化逻辑（~30 行），新增 `pnpm-workspace.yaml` 条目 |
| `src/data-storage/sync-engine/` (修改) | 新增 `getRegisteredSources()` 方法（~5 行），可选新增 `getSessions()` 或聚合方法（~30 行），新增日志模块（~50 行） |
| `src/shared/` (无变更) | 复用现有 `core-types`、`errors`、`telemetry` |
| 依赖新增 | orchestrator 新增 `@hon/trading-agents/market-data-sync` 依赖；admin/web 新增 React 19、Vite 等前端依赖 |
| 构建 | admin/web 需独立的 `vite build` 步骤；orchestrator 启动时加载其构建产物 |
