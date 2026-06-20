## Why

当前编排层认证仅支持单一 `X-API-Key` 头校验（`ORCHESTRATOR_API_KEY` 环境变量），无用户概念，无角色区分。下一轮 Sprint 将构建交易策略管理、交易检查打分表、交易日志等应用——这些应用的数据均归属于具体用户，必须在业务开发前铺好多租户地基。架构概述 §6.3 已定义 `ToolDefinition.requiredRole`（`user` / `analyst` / `trader` / `admin`），当前仅缺实现。

## What Changes

- **BREAKING**: 编排层认证机制从 `X-API-Key` 头升级为 Bearer JWT 令牌。旧环境变量 `ORCHESTRATOR_API_KEY` 被 `JWT_SECRET` 取代。
- 新增 `shared/core-types` 用户身份类型：`User`、`UserRole`、`JwtPayload`、Fastify 请求扩展声明
- 新增 `ai-orchestrator/server` JWT 签发/校验逻辑、登录路由、用户 CRUD 路由、`users` 数据库表
- 升级 `auth.ts` 中间件：解析 Bearer token → 注入 `request.user`，新增 `requireRole()` 角色守卫
- 新增 `apps/admin` 登录页面和用户管理页面
- 兼容模式：`JWT_SECRET` 未设置时注入默认 `dev-user`（保持现有 dev 流程不中断）

## Capabilities

### New Capabilities
- **`shared--core-types--user`**: 用户身份类型定义 — `User` 接口、`UserRole` 联合类型、`JwtPayload` 接口、Fastify `request.user` 类型扩展
- **`ai-orchestrator--server--auth`**: JWT 认证路由与中间件 — `POST /auth/login` 签发、Bearer token 校验、`requireRole()` 守卫、`users` 表迁移与 CRUD
- **`apps--admin--auth-ui`**: Admin 前端认证 UI — 登录页面、token 存储/过期处理、用户管理页面（admin 专属）

### Modified Capabilities
- **`ai-orchestrator--server`**: 认证机制从 API Key 变更为 JWT Bearer Token（spec 原表述为"Phase 3 升级"，现提前到 Phase 2 实施）
- **`shared--core-types`**: 新增 User 相关类型的导出项，不改变现有类型接口

## Impact

- **代码**: `src/shared/core-types/`（新增 user.ts）、`src/ai-orchestrator/server/`（auth 路由 + 中间件改造 + 迁移）、`src/apps/admin/web/`（登录页 + 用户管理页）
- **数据库**: 新建 `users` 表（`002-users.sql`），与现有 sync-engine 共享 PG
- **配置**: `.env` 移除 `ORCHESTRATOR_API_KEY`，新增 `JWT_SECRET`
- **依赖**: 新增 `jsonwebtoken`、`bcrypt` 两个 npm 包
- **下游影响**: 无 — 编排层是唯一认证点，下层信任编排层传递的 `userId`
