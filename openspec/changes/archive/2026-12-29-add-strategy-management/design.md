## Context

当前用户可以在 Crypto 应用中扫描市场信号，但已有的 `strategies` 表（PG 中）没有配套的 API 和 UI。用户无法在界面上创建、查看、管理自己的交易策略。

应用架构采用六层分层设计（apps → ai-orchestrator → services → strategy-signal → trading-engine → market-interface → data-storage），本次变更横跨 `services/`（新服务）和 `apps/crypto/web/`（前端页面）两层。

Scanner 服务当前是前端所有 `/api/*` 请求的唯一入口，由 Vite proxy 统一代理。新增的策略服务将独立部署（`:3003`），Vite proxy 直接根据 path 前缀分发请求，不经过 Scanner。

## Goals / Non-Goals

**Goals:**
- 提供策略 CRUD API：创建/列表/详情/更新策略记录
- 提供 3 个前端页面：策略列表、新增策略、编辑策略
- 侧边导航增加"策略管理"入口（含子菜单：添加策略、编辑策略）
- 保持 Scanner 服务的单一职责（不代理策略相关路由）
- 遵循架构分层：`services/` 管后端逻辑，`apps/crypto/web/` 管 UI

**Non-Goals:**
- 不实现策略删除（硬删除或软删除均暂不纳入）
- 不涉及策略执行（信号 → 下单的链路）
- 不与 Strategy Runner 交互（本变更只管理策略元数据）
- 不实现搜索/筛选/分页（列表示简单全量查询）
- 不涉及 auth 权限（当前假设所有已登录用户可管理策略）

## Decisions

### 1. 策略服务独立部署而非合并到 Scanner

**选择**：新建 `src/services/strategies/` 独立 Fastify 进程（`:3003`）

**理由**：
- 架构要求"每个服务 = 独立 Fastify 进程"，Scanner 不应承载策略管理能力
- 策略管理与扫描是正交领域，混在同一服务违反单一职责
- 后续 A 股等其他市场也需要策略管理，独立服务可直接复用

**替代方案考虑**：代理路由放 Scanner 内 → 拒绝，理由同上。

### 2. Vite proxy 直接路由到策略服务而非 Scanner 代理

**选择**：在 `vite.config.ts` 中添加 `'/api/strategies'` → `:3003`，放在通用 `'/api'` → `:3000` 规则之前

**理由**：
- 前端不需要知道下游有哪些服务，proxy 层做路由分发
- http-proxy 支持最长前缀匹配，`/api/strategies` 优先于 `/api`
- 生产部署时用反向代理（nginx/Caddy）做同样的事，迁移成本为零

### 3. 表单设计

**选择**：纯受控表单（Controlled Form），不使用第三方表单库

**理由**：
- 表单简单（仅 3 个字段：`name`、`description`、`status`），不需要 react-hook-form 或 Formik
- `market_type` 自动填充 `'crypto'`，不在 UI 中展示
- 减少额外依赖

### 4. API 设计遵循 RESTful 风格

**选择**：
- `GET    /api/strategies` — 策略列表
- `POST   /api/strategies` — 创建策略
- `GET    /api/strategies/:id` — 策略详情
- `PUT    /api/strategies/:id` — 更新策略

**理由**：
- 简单直观，CRUD 操作映射清晰
- 与现有 Scanner API 风格一致（JSON body、HTTP status codes）

## Risks / Trade-offs

| 风险 | 缓解措施 |
|------|---------|
| 策略服务启动失败或崩溃影响前端 | 前端 API 调用有 `withRetry` + `handleFetch` 机制兜底，服务不可用时报错不崩溃 |
| 新增 proxy 规则在开发和生产不一致 | Vite proxy 和 nginx proxy 的 path 前缀保持一致，迁移时仅改目标地址 |
| 数据库连接配置泄露 | 策略服务通过环境变量读取 PG 连接串，不硬编码 |
