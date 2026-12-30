# shared--auth Specification

## Purpose

跨层复用的 JWT 鉴权中间件与签发校验工具。

## Requirements

### Requirement: 跨层 JWT 鉴权中间件
系统 SHALL 在 `@hon/edgeloop-shared-auth` 包中提供 `requireAuth` Fastify 中间件，从 `Authorization: Bearer <token>` 头提取并校验 JWT，校验通过后注入 `request.user = { userId, role }`。该中间件 SHALL 可被 `ai-orchestrator` 与 `services/trading` 等任意层复用，消除上层 auth 代码被下层反向 import 的分层违规。

#### Scenario: 合法 token 注入 user
- **WHEN** 请求携带有效的 `Authorization: Bearer <jwt>`
- **THEN** `request.user.userId` = JWT `sub`，`request.user.role` = JWT `role`，请求继续

#### Scenario: 缺失 token 返回 401
- **WHEN** 请求无 `Authorization` 头或格式非 `Bearer <token>`
- **THEN** 返回 401，code `AUTH_MISSING_TOKEN`

#### Scenario: 无效/过期 token 返回 401
- **WHEN** 请求携带签名错误或过期的 token
- **THEN** 返回 401，code `AUTH_INVALID_TOKEN`

`@hon/edgeloop-shared-auth` SHALL 是 `FastifyRequest.user` 模块增强的唯一归属（增强声明随包产出到 `.d.ts`），消费方（`ai-orchestrator`、`services/trading` 等）SHALL 直接依赖本包以获得 `request.user` 的强类型，SHALL NOT 在其它包重复声明该增强。

#### Scenario: 消费方看到强类型 request.user
- **WHEN** 直接依赖 `@hon/edgeloop-shared-auth` 的服务读取 `FastifyRequest.user`
- **THEN** typecheck 通过，`request.user` 类型为 `{ userId: string; role: UserRole }`，不出现 `TS2339: Property 'user' does not exist`

#### Scenario: 角色守卫 requireRole
- **WHEN** 路由配置 `preHandler: [requireAuth, requireRole('admin')]` 且当前用户角色不在允许列表
- **THEN** 返回 403，code `FORBIDDEN`

### Requirement: JWT 签发与校验工具
系统 SHALL 提供 `signToken(userId, role)` 与 `verifyToken(token)` 工具函数（HS256，密钥从 `JWT_SECRET` 读取）。`verifyToken` SHALL 校验必要字段（`sub`/`iat`/`exp`）与角色合法性，非法时抛错。`signToken` 在 `JWT_SECRET` 未配置或长度不足 32 字符时 SHALL 抛错。

#### Scenario: 签发后校验可还原
- **WHEN** `signToken('uuid-1', 'trader')` 后对其结果 `verifyToken`
- **THEN** 返回 `{ sub: 'uuid-1', role: 'trader', iat, exp }`

#### Scenario: 非法角色被拒绝
- **WHEN** token payload 中 `role` 不在 `admin/trader/analyst/user`
- **THEN** `verifyToken` 抛错

### Requirement: dev 环境回退用户可配置
`requireAuth` 在 `JWT_SECRET` 未设置且 `NODE_ENV !== 'production'` 时 SHALL 注入开发默认用户 `{ userId: process.env.DEFAULT_USER_ID ?? 'dev-user', role: 'admin' }`，使无 JWT 的开发环境仍可运行，且回退用户 ID 可通过 `DEFAULT_USER_ID` 环境变量配置（以满足 `trader_id UUID` 外键约束）。

#### Scenario: 配置 DEFAULT_USER_ID 回退为 UUID
- **WHEN** 设 `DEFAULT_USER_ID=real-uuid` 且 `JWT_SECRET` 未设置
- **THEN** `request.user.userId` = `real-uuid`，role = `admin`

#### Scenario: 未配置时回退 dev-user
- **WHEN** 未设 `DEFAULT_USER_ID` 且 `JWT_SECRET` 未设置
- **THEN** `request.user.userId` = `dev-user`，role = `admin`

#### Scenario: 生产环境缺 JWT_SECRET 拒绝全部
- **WHEN** `NODE_ENV=production` 且 `JWT_SECRET` 未设置
- **THEN** 返回 500，code `SERVER_CONFIG_ERROR`
