# Proposal — summary-auth-hardening

## Why

动态交易总结功能（Phase A/B 已落地）当前在 `services/trading` 聚合进程内用 `DEFAULT_USER_ID` 硬编码注入 `trader_id`，**完全无鉴权**。这意味着在多用户场景下，任何调用方都能读写他人的模板与总结，违背设计文档 §7:4「按 `trader_id` 隔离」与 §6「越权 403 测试」的核心约束。

根因是分层违规：`ai-orchestrator` 持有 `requireAuth`/`verifyToken`，而按 §5 静态依赖规则下层（`services/trading`）不可反向 import 上层。鉴权能力必须先下沉到 `shared/`，才能被 trading 合法复用。

## What Changes

- **新增 `shared/auth` workspace 包**：将 `requireAuth` / `requireRole` / `verifyToken` / `signToken` 从 `ai-orchestrator/server/src/{middleware/auth,auth/jwt}.ts` 下沉到 `shared/auth`，依赖 `@hon/edgeloop-types` 与 `jsonwebtoken`。
- **`ai-orchestrator` 改为引用 `shared/auth`**：移除本地 `auth/jwt.ts` 与 `middleware/auth.ts`，所有 `requireAuth`/`requireRole`/`signToken`/`verifyToken` 的 import 改为从 `@hon/edgeloop/shared-auth` 引入，行为与现有测试保持兼容。
- **`services/trading` 接入鉴权**：summary 路由（模板 CRUD + 总结 CRUD + round-trips 列表）加 `requireAuth` preHandler，从 JWT 解析 `trader_id` 替换 `defaultUserId`；dev 模式回退保留向后兼容（见 design）。
- **补越权 403 测试**：trader A 用自身 token 访问 trader B 的模板/总结返回 403。
- **dev 回退用户可配置**：`requireAuth` 的 dev 回退用户 ID 由 `DEFAULT_USER_ID` 环境变量控制（原硬编码 `'dev-user'`），避免破坏 `trader_id UUID` 外键约束。

## Capabilities

### New Capabilities
- `shared--auth` — 跨层复用的 JWT 鉴权中间件与签发/校验工具（`requireAuth`/`requireRole`/`verifyToken`/`signToken`）。

### Modified Capabilities
- `services--trading--summary-core` — summary 路由从「无鉴权 + `defaultUserId` 注入」改为「`requireAuth` 鉴权 + 从 JWT 解析 `trader_id`」。

## Impact

- **新增包**：`src/shared/auth/`（workspace 包 `@hon/edgeloop/shared-auth`）。
- **修改包**：`ai-orchestrator`（import 迁移，删 2 文件）、`service-trading`（新增依赖 `@hon/edgeloop/shared-auth`，summary 路由改造）。
- **依赖变更**：`ai-orchestrator/server` 的 `jsonwebtoken` 依赖移至 `shared/auth`；`service-trading` 新增 `@hon/edgeloop/shared-auth`（间接获得 jsonwebtoken）。
- **行为变更**：生产环境 `services/trading` 所有 summary 接口现在需要 `Authorization: Bearer <jwt>`；无 token 返回 401。
- **测试**：`ai-orchestrator` 现有 `auth.test.ts`/`jwt.test.ts` 改为引用 shared 包（或保留在 orchestrator 内作为集成测试）；新增 `service-trading` 越权 403 测试。
