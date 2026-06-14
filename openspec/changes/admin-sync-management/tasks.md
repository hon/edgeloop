# 实施任务清单

> 完整任务编排见 `openspec/specs/apps--admin--sync-management/spec.md` §6

## 1. 基础设施 (Phase 1)

- [x] 1.1 创建 `src/apps/admin/web/` 目录结构，初始化 Vite + React 19 + TypeScript 项目（`package.json`、`vite.config.ts`、`tsconfig.json`、`index.html`、`src/main.tsx`、`src/vite-env.d.ts`）
- [x] 1.2 创建 `src/apps/admin/README.md`，描述包职责、快速开始、API 概览、关联文档
- [x] 1.3 在 `pnpm-workspace.yaml` 中添加 `src/apps/admin/web` 路径
- [x] 1.4 在 orchestrator 中创建 `src/ai-orchestrator/server/src/routes/admin.ts`（空路由骨架 + Fastify 插件注册格式）
- [x] 1.5 在 orchestrator 的 `package.json` 中添加 `@hon/trading-agents/market-data-sync` 依赖
- [x] 1.6 orchestrator `index.ts` 中注册数据源工厂（`SyncManager.registerSource()` 注册 OKX/TICKFLOW/PYTDX），初始化 DuckDB，注册 admin 路由

## 2. SyncEngine 增强 (Phase 2 前置)

- [x] 2.1 `SyncManager` 新增 `static getRegisteredSources(): string[]` 方法，暴露 `factories` key 集合
- [x] 2.2 `SyncStateManager` 新增 `getSessions()` 方法暴露完整 `sessions` 树，供 orchestrator 状态聚合使用
- [x] 2.3 sync-engine 新增文件日志写入模块（`src/data-storage/sync-engine/src/logging/`），支持 `sync-{exchange}-{date}-{time}-{mode}.log` 格式

## 3. 后端 API — 同步操作 (Phase 2)

- [x] 3.1 实现 `POST /api/v1/admin/sync/run` — 调用 `SyncManager.run()`，含并发锁（运行中返回 409），参数校验
- [x] 3.2 实现 `POST /api/v1/admin/sync/run-auto` — 调用 `SyncManager.runAuto()`，复用并发锁
- [x] 3.3 实现 `GET /api/v1/admin/sync/status` — 遍历 `SyncStateManager.getSessions()` 按 exchange 维度聚合返回概览
- [x] 3.4 实现 `GET /api/v1/admin/sync/status/:exchange` — 按周期维度聚合指定 exchange 的详细状态
- [x] 3.5 实现 `GET /api/v1/admin/sync/sources` — 返回 `SyncManager.getRegisteredSources()`
- [x] 3.6 实现 `GET /api/v1/admin/sync/config` — 调用 `loadConfig()`，返回当前同步配置
- [x] 3.7 实现 `PUT /api/v1/admin/sync/config` — JSON 校验 + 原子写入（临时文件 + rename）+ 原文件备份
- [x] 3.8 实现 `POST /api/v1/admin/sync/reset` — 调用 `SyncStateManager.resetSession()`，含参数校验
- [x] 3.9 实现 `GET /api/v1/admin/sync/logs` 和 `GET /api/v1/admin/sync/logs/:filename` — 日志文件列表 + 内容查看（含路径遍历防护、白名单校验）
- [x] 3.10 实现 `GET /api/v1/admin/sync/health` — DuckDB `SELECT 1` 连通性检查 + 配置文件可读性检查
- [x] 3.11 在 orchestrator `index.ts` 中注册所有 admin 路由，通过 `{ preHandler: requireAuth }` 中间件做 API Key 鉴权

## 4. 前端 — API 层和布局 (Phase 3)

- [x] 4.1 实现 `src/apps/admin/web/src/api/sync.ts` — 封装所有 admin API 的 fetch 调用（run/run-auto/status/sources/config/reset/logs/health）
- [x] 4.2 复制/复用 scanner UI 的 `useApiCall.ts` hook 到 admin 项目
- [x] 4.3 实现 `src/apps/admin/web/src/components/layout/Sidebar.tsx` — 左侧导航栏（总览/同步/配置/日志 + 状态指示）
- [x] 4.4 实现 `src/apps/admin/web/src/components/layout/Header.tsx` — 顶部标题栏（当前页面名称 + 健康状态指示）

## 5. 前端 — 页面组件 (Phase 3)

- [x] 5.1 实现 `src/apps/admin/web/src/components/sync/SyncOverview.tsx` — 总览页：各交易所状态卡片 + 快速同步操作面板 + API 状态指示
- [x] 5.2 实现 `src/apps/admin/web/src/components/sync/ExchangeDetail.tsx` — 同步详情页：交易所选择器 + 周期状态表格 + 同步操作面板（全量/增量切换）
- [x] 5.3 实现 `src/apps/admin/web/src/components/config/SyncConfig.tsx` — 配置页：JSON 编辑器（textarea）+ 保存/重置按钮 + 格式校验提示
- [x] 5.4 实现 `src/apps/admin/web/src/components/logs/SyncLogs.tsx` — 日志页：日志文件列表 + 内容预览（支持 lines 参数）

## 6. 前端 — 组装与部署 (Phase 3)

- [x] 6.1 实现 `src/apps/admin/web/src/App.tsx` — 左侧导航 + 内容区路由组装（React state 驱动页面切换）
- [x] 6.2 实现 `src/apps/admin/web/src/types.ts` — 所有 API 请求/响应的 TypeScript 类型定义
- [x] 6.3 orchestrator 通过 `@fastify/static` 托管 admin 前端构建产物（`dist/admin/`）

## 7. 测试与完善 (Phase 4)

- [x] 7.1 orchestrator 管理面路由单元测试（每个端点至少 2 个场景：正常 + 异常）
- [x] 7.2 Admin UI 组件测试（关键交互覆盖）
- [x] 7.3 端到端冒烟测试：admin UI → orchestrator → sync-engine 完整链路
- [x] 7.4 更新项目看板 `dashboard/data/inventory.json`
- [x] 7.5 运行 `pnpm build` 确认全量构建通过，运行 `pnpm test` 确认所有测试通过
