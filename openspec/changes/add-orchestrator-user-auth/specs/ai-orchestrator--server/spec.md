# AI 编排层服务器规范 — Delta Spec

> Baseline: `openspec/specs/ai-orchestrator--server/spec.md`

## MODIFIED Requirements

### Requirement: 设计决策表 — 认证方案

原表（Baseline 第 15 行）:

| 决策 | 选择 | 备选方案 | 理由 |
|------|------|----------|------|
| 认证 | API Key（X-API-Key header） | JWT / OAuth | Phase 2 简洁方案，Phase 3 升级 |

变更为:

| 决策 | 选择 | 备选方案 | 理由 |
|------|------|----------|------|
| 认证 | JWT Bearer Token (HS256) | OAuth / SAML | Phase 2 即引入多用户支持，采用标准 JWT 方案，为后续多租户业务铺路 |

### Requirement: 路由认证

编排层的认证中间件 SHALL 支持 JWT Bearer Token 认证。交易相关路由和用户管理路由 SHALL 使用 `preHandler: requireAuth` 保护，未认证请求返回 401。编排层 SHALL 同时提供 `requireRole()` 中间件用于角色级访问控制。

#### Scenario: 未携带 token 访问受保护接口
- **WHEN** POST `/api/v1/order` 或 GET `/admin/users` 且请求头缺少 `Authorization: Bearer <token>`
- **THEN** HTTP 401，响应体包含 `{ code: "AUTH_MISSING_TOKEN", message: "缺少认证令牌" }`

#### Scenario: 携带无效 token 访问受保护接口
- **WHEN** POST `/api/v1/order` 且 token 过期或签名无效
- **THEN** HTTP 401，响应体包含 `{ code: "AUTH_INVALID_TOKEN", message: "令牌无效或已过期" }`

#### Scenario: 开发模式兼容（JWT_SECRET 未设置）
- **WHEN** 环境变量 `JWT_SECRET` 未设置
- **THEN** 所有请求免认证放行，`request.user` 自动注入 `{ userId: 'dev-user', role: 'admin' }`

#### Scenario: 角色不足访问受限接口
- **WHEN** trader 用户访问 `GET /admin/users`（需 admin 角色）
- **THEN** HTTP 403，响应体包含 `{ code: "FORBIDDEN", message: "需要角色: admin" }`

## ADDED Requirements

### Requirement: 认证路由注册

编排层 SHALL 在服务启动时注册认证路由（`/auth/login`、`/auth/logout`、`/auth/me`）和用户管理路由（`/admin/users/*`）。

#### Scenario: 认证路由可访问
- **WHEN** 编排层服务启动完成
- **THEN** `POST /auth/login`、`GET /auth/me`、`GET /admin/users` 等端点可接受请求

### Requirement: 用户数据初始化

编排层 SHALL 在启动时执行 users 表迁移（`002-users.sql`），确保 users 表在服务可用前就已就绪。

#### Scenario: 首次启动建表
- **WHEN** 编排层首次启动且 users 表不存在
- **THEN** 自动创建 users 表
