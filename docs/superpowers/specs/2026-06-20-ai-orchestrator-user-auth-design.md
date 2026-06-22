# 编排层用户身份系统 — 最小可行设计与扩展预留

**日期**: 2026-06-20
**状态**: 草案

---

## 1. 背景与动机

当前编排层认证使用玩具级方案：单一 `X-API-Key` 头校验，无用户概念，无角色区分。这无法支撑后续应用层开发——下一轮 Sprint 将构建交易策略管理、交易检查打分表、交易日志等应用，这些应用的数据都归属于具体用户。

### 1.1 为什么现在做

架构概述 §6.3（`ToolDefinition.requiredRole`）已定义角色模型 `'user' | 'analyst' | 'trader' | 'admin'`，但无实现。架构设计已预留正确的接入点和类型位置，现在实现仅是兑现设计——而非新建概念。

单用户版本向多用户迁移的代价是全链路的：DB 表加列 → Service 加过滤 → Route 加 context → Test 补 fixture → UI 改数据流。这比一开始就铺好多租户地基多花 3-5 倍时间。

### 1.2 设计目标

首先做的事情只有一件：**让系统的每个请求都能携带"谁在操作"的身份信息，且后续业务开发无需关心认证细节。**

- **最小实现**：`users` 表 + JWT 签发/校验 + 角色中间件 + 请求上下文注入。不包含注册页、密码重置、邮箱验证等 L2 功能。
- **扩展预留**：表结构、API 设计、目录组织均考虑未来叠加完整用户系统时无需重构。

---

## 2. 架构落位

本设计遵循架构概述 §5 的依赖规则与 §6 的编排层定位。

### 2.1 分层归属

```
apps/admin/web/                    ← 登录页 + 用户管理 UI
      │  HTTP (Bearer Token)
      ▼
ai-orchestrator/server/            ← JWT 签发/校验 + 用户路由 + users 表迁移
      │  gRPC metadata: x-user-id
      ▼
strategy-signal / trading-engine   ← 只消费 userId，不做认证
      │  Type import
      ▼
shared/core-types/                 ← User / UserRole / JwtPayload 类型定义

**gRPC 上下文传播**（编排层 → 下游服务）：
```
编排层 Route Handler
  request.user = { userId, role }   ← 认证中间件注入
        │
        ▼
  gRPC Client Interceptor           ← 在发起 gRPC 调用时自动附加
  将 request.user.userId 注入        → gRPC metadata: { 'x-user-id': userId }
        │
        ▼
  下游服务 (strategy-signal / trading-engine)
  从 gRPC metadata 读取 x-user-id    ← 不再做认证校验，直接消费
```

**实现要点**：
- 编排层的 gRPC client 在构造函数中接受 `getUserContext: () => { userId: string; role: UserRole } | undefined` 函数
- 每次 gRPC 调用前，client interceptor 调用 `getUserContext()` 获取当前请求上下文，注入 metadata
- 在 Fastify 中，利用 `AsyncLocalStorage` 存储请求级 `request.user`，确保异步调用链路中 userId 不丢失
- 下游服务的 gRPC server interceptor 从 metadata 提取 `x-user-id`，填入请求 context，业务逻辑直接使用

**原则**：编排层是唯一认证点。下层信任编排层传递的 `userId`，不做二次校验。这样 Phase 4 引入 AI Agent 时，Agent 可以代表用户调用工具——下游层不感知调用者是人还是 AI。

### 2.2 文件落点

| 零件 | 路径 | 理由 |
|------|------|------|
| 用户类型 + Fastify 声明扩展 | `src/shared/core-types/src/user.ts` | `User`/`UserRole`/`JwtPayload` 类型 + `declare module 'fastify'` 扩展 `FastifyRequest.user`。放在 shared 中确保跨层可用，TS 自动合并声明 |
| 用户类型导出 | `src/shared/core-types/src/index.ts` | 追加 `export * from './user'` |
| 用户表 DDL | `src/ai-orchestrator/server/migrations/002-users.sql` | 编排层自管数据，与 sync-engine 共享 PG |
| 迁移执行脚本 | `src/ai-orchestrator/server/src/db/migrate.ts` | 编排层迁移 runner：读取 `migrations/` 目录，按序执行 SQL，记录执行状态到 `_migrations` 表 |
| JWT 工具 | `src/ai-orchestrator/server/src/auth/jwt.ts` | JWT 签发/校验逻辑 |
| gRPC Client 上下文传播 | `src/ai-orchestrator/server/src/grpc/context.ts` | `AsyncLocalStorage` 存储请求级 `userId`，gRPC interceptor 在每次调用时注入 `x-user-id` metadata |
| 升级认证中间件 | `src/ai-orchestrator/server/src/middleware/auth.ts` | 替换当前 API Key 逻辑 |
| 用户路由 | `src/ai-orchestrator/server/src/routes/auth.ts` | 登录/登出/用户 CRUD |
| 登录页 | `src/apps/admin/web/src/pages/Login.tsx` | 最小登录 UI |
| 用户管理页 | `src/apps/admin/web/src/pages/Users.tsx` | admin 专属的用户管理 UI |

---

## 3. 数据模型

### 3.1 `users` 表

当前作用域仅需一个 `users` 表。为未来组织/团队场景预留 `organization_id` 字段，但 MVP 不做实际关联。

```sql
-- src/ai-orchestrator/server/migrations/002-users.sql
-- 编排层用户身份表
-- 幂等：所有 CREATE 使用 IF NOT EXISTS

CREATE TABLE IF NOT EXISTS users (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    username        VARCHAR(64)  NOT NULL UNIQUE,
    password_hash   VARCHAR(255) NOT NULL,
    display_name    VARCHAR(128),
    role            VARCHAR(32)  NOT NULL DEFAULT 'trader'
                    CHECK (role IN ('admin', 'trader', 'analyst', 'user')),
    email           VARCHAR(255),
    is_active       BOOLEAN      NOT NULL DEFAULT TRUE,
    -- 扩展预留
    organization_id UUID,              -- 未来多租户：关联 organizations 表
    metadata        JSONB DEFAULT '{}', -- 扩展属性（偏好设置等。避免频繁 DDL）
    -- 审计信息
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT now(),
    last_login_at   TIMESTAMPTZ
);

-- 索引
CREATE INDEX IF NOT EXISTS idx_users_username  ON users (username);
CREATE INDEX IF NOT EXISTS idx_users_role      ON users (role);
CREATE INDEX IF NOT EXISTS idx_users_is_active ON users (is_active) WHERE is_active = TRUE;
```

### 3.2 TypeScript 类型

```typescript
// src/shared/core-types/src/user.ts

/**
 * 系统用户角色。
 *
 * 对应架构概述 §6.3 ToolDefinition.requiredRole 的角色定义。
 * - 'admin'    系统管理员，可管理同步/用户/全局配置
 * - 'trader'   交易员，可创建/管理策略、查看持仓、执行交易
 * - 'analyst'  分析师，可查看行情/信号/报告，不可执行交易
 * - 'user'     基础用户，只读访问
 */
export type UserRole = 'admin' | 'trader' | 'analyst' | 'user'

/**
 * 数据库中用户记录的 TypeScript 表示。
 *
 * password_hash 不在本接口中——它只存在于 DB 层和 JWT 签发链路中。
 * API 响应用 `User` 类型，Service 层的查询方法显式 SELECT 不含 password_hash 的列集合，
 * 从类型层面杜绝敏感字段泄露到前端。
 */
export interface User {
  id: string
  username: string
  displayName: string | null
  role: UserRole
  email: string | null
  isActive: boolean
  createdAt: string
  updatedAt: string
  lastLoginAt: string | null
}

/**
 * JWT Payload — 嵌入 token 中的用户身份信息。
 * 保持最小化以减少 token 体积。
 */
export interface JwtPayload {
  sub: string      // user.id
  role: UserRole
  iat: number      // issued at (Unix seconds)
  exp: number      // expiration (Unix seconds)
}

/**
 * Fastify 请求上下文扩展 — 认证中间件解析 JWT 后注入。
 *
 * @example
 * app.post('/api/strategies', async (request) => {
 *   const userId = request.user!.userId
 *   // userId 由认证中间件保证非空
 * })
 */
declare module 'fastify' {
  interface FastifyRequest {
    user?: {
      userId: string
      role: UserRole
    }
  }
}
```

### 3.3 扩展设计

| 扩展点 | 当前状态 | 未来扩展路径 |
|--------|---------|-------------|
| 组织/团队 | `organization_id` 列预留，无实际关联 | 新增 `organizations` 表 + FK，路由层根据 org 隔离数据 |
| 细粒度权限 | 仅角色级 `role` | `role` 可升级为 RBAC：`user_roles` 多对多 + `permissions` 表 |
| SSO / OAuth | 仅 username/password | 新增 `oauth_providers` 表 + `src/auth/oauth.ts` |
| 用户偏好 | `metadata JSONB` | 前端存储，服务端不做结构化校验，避免频繁 DDL |
| 密码策略 | 无 | `password_hash` 列已预留，未来加 bcrypt/scrypt rounds、密码强度校验 |
| 审计表 | 无 | 架构概述 §8 已定义审计日志 schema，与用户表独立 |

---

## 4. API 设计

### 4.1 端点总览

| 方法 | 路径 | 认证 | 角色 | 说明 |
|------|------|------|------|------|
| `POST` | `/api/v1/auth/login` | ❌ | - | 用户名+密码 → JWT |
| `POST` | `/api/v1/auth/logout` | ✅ | 任意 | 令牌失效（客户端丢弃即可，MVP 无服务端黑名单） |
| `GET` | `/api/v1/auth/me` | ✅ | 任意 | 返回当前用户信息 |
| `PUT` | `/api/v1/auth/password` | ✅ | 任意 | 修改当前用户密码（需旧密码验证） |
| `GET` | `/api/v1/admin/users` | ✅ | admin | 用户列表 |
| `POST` | `/api/v1/admin/users` | ✅ | admin | 创建用户 |
| `PUT` | `/api/v1/admin/users/:id` | ✅ | admin | 更新用户 |
| `DELETE` | `/api/v1/admin/users/:id` | ✅ | admin | 删除用户（软删除：设置 `is_active = false`） |

### 4.2 请求/响应示例

**POST /api/v1/auth/login**

```json
// 请求
{ "username": "trader01", "password": "secret123" }

// 成功 200
{
  "token": "eyJhbGciOiJIUzI1NiIs...",
  "user": {
    "id": "uuid",
    "username": "trader01",
    "displayName": "张交易",
    "role": "trader",
    "email": null,
    "isActive": true,
    "createdAt": "2026-06-20T...",
    "updatedAt": "2026-06-20T...",
    "lastLoginAt": "2026-06-20T..."
  }
}

// 失败 401
{ "code": "AUTH_INVALID_CREDENTIALS", "message": "用户名或密码错误" }
```

**GET /api/v1/admin/users**

```json
{
  "users": [
    { "id": "uuid1", "username": "admin", "role": "admin", "isActive": true, ... },
    { "id": "uuid2", "username": "trader01", "role": "trader", "isActive": true, ... }
  ]
}
```

**PUT /api/v1/auth/password**

```json
// 请求
{ "oldPassword": "secret123", "newPassword": "newSecret456" }

// 成功 200
{ "status": "ok", "message": "密码已更新" }

// 失败 401（旧密码错误）
{ "code": "AUTH_INVALID_CREDENTIALS", "message": "旧密码错误" }

// 失败 400（新密码不符合要求）
{ "code": "PASSWORD_TOO_WEAK", "message": "密码长度至少 8 个字符" }
```

### 4.3 JWT 配置

```bash
# .env 新增
JWT_SECRET=your-256-bit-secret-change-in-production
JWT_EXPIRES_IN=24h
```

- 签名算法：`HS256`
- 过期时间：默认 24 小时（可配置）
- Token 通过 `Authorization: Bearer <token>` 头传递
- 无 refresh token（MVP 阶段简化，后续添加）

---

## 5. 中间件链

### 5.1 认证流程

```
请求到达 Fastify
       │
       ▼
[requireAuth]  ← 逐路由 preHandler（与现有 admin.ts 模式一致）
       │         解析 Authorization 头
       │         ├─ 无 token → 401
       │         └─ token 过期/无效 → 401
       ▼
  request.user = { userId, role }  ← 注入请求上下文
       │
       ▼
  [业务路由 handler] ← 直接使用 request.user，无需重复解析
```

> **为什么不用全局 preHandler？** 全局认证会拦截 `/health`、OAS 文档等公开端点。逐路由显式声明认证要求更精准，也符合现有 `admin.ts` 中 `preHandler: requireAuth` 的一致模式。

### 5.2 升级现有 auth.ts

```typescript
// src/ai-orchestrator/server/src/middleware/auth.ts

import type { FastifyReply, FastifyRequest } from 'fastify'
import type { JwtPayload } from '@hon/edgeloop/types'    // ※ 实施时以项目实际的 core-types 包别名为准
import { verifyToken } from '../auth/jwt'
import { ErrorCodes } from '@hon/edgeloop/errors'       // ※ 实施时以项目实际的 errors 包别名为准

/**
 * 全局 JWT 认证中间件。
 *
 * 从 Authorization header 中提取 Bearer token，
 * 验证后将 userId 和 role 注入 request.user。
 *
 * 兼容开发模式：若 JWT_SECRET 未设置且 NODE_ENV !== 'production'，
 * 注入默认 admin 用户（向后兼容现有 dev 流程）。
 * 生产环境下 JWT_SECRET 必须设置，否则所有请求返回 401。
 *
 * @param request - Fastify 请求对象
 * @param reply - Fastify 响应对象
 */
export async function requireAuth(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  // 兼容模式：仅开发环境且未配置 JWT_SECRET 时，注入默认 admin 用户
  // 生产环境强制要求：缺少 JWT_SECRET 直接拒绝所有请求
  if (!process.env.JWT_SECRET) {
    if (process.env.NODE_ENV === 'production') {
      return reply.status(500).send({
        code: 'SERVER_MISCONFIGURED',
        message: 'JWT_SECRET 未设置，无法提供服务',
      })
    }
    console.warn('[auth] ⚠️ JWT_SECRET 未设置，使用 dev-user (admin) 兼容模式。生产环境必须设置 JWT_SECRET！')
    request.user = { userId: 'dev-user', role: 'admin' }
    return
  }

  const header = request.headers.authorization
  if (!header?.startsWith('Bearer ')) {
    return reply.status(401).send({
      code: ErrorCodes.SHARED_AUTH_FAILED.code,
      message: '缺少认证令牌',
    })
  }

  const token = header.slice(7)
  try {
    const payload: JwtPayload = verifyToken(token)
    request.user = { userId: payload.sub, role: payload.role }
  } catch {
    return reply.status(401).send({
      code: ErrorCodes.SHARED_AUTH_FAILED.code,
      message: '令牌无效或已过期',
    })
  }
}

/**
 * 角色守卫 — 在 requireAuth 之后执行。
 *
 * @param allowedRoles - 允许访问的角色列表
 * @returns Fastify preHandler
 */
export function requireRole(
  ...allowedRoles: UserRole[]
): (request: FastifyRequest, reply: FastifyReply) => Promise<void> {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    const role = request.user?.role
    if (!role || !allowedRoles.includes(role)) {
      return reply.status(403).send({
        code: 'FORBIDDEN',
        message: `需要角色: ${allowedRoles.join(' 或 ')}`,
      })
    }
  }
}
```

### 5.3 路由中的使用方式

```typescript
// 公开路由（不需要认证）
app.post('/api/v1/auth/login', loginHandler)

// 需要认证的路由
app.get('/api/v1/auth/me', { preHandler: requireAuth }, meHandler)
app.put('/api/v1/auth/password', { preHandler: requireAuth }, changePasswordHandler)

// 需要认证 + 特定角色
app.get('/api/v1/admin/users', {
  preHandler: [requireAuth, requireRole('admin')]
}, listUsersHandler)
```

---

## 6. 前端设计（最小实现）

### 6.1 Admin 登录页

`apps/admin/web/` 当前无登录页——管理员直接访问 `/#/overview`。新增：

- `POST /api/v1/auth/login` 成功后存储 token 到 `localStorage`
- 所有 API 请求携带 `Authorization: Bearer <token>`
- Token 过期 → 自动跳转回登录页
- 路由守卫：未认证时所有 `/admin/*` 路径重定向到登录页

### 6.2 用户管理页（admin 专属）

`/admin/#/users` 页面：
- 用户列表表格（用户名、角色、状态、最后登录时间）
- 新建用户表单（用户名、密码、角色）
- 编辑/禁用用户
- 仅 `admin` 角色可访问

### 6.3 token 管理

```typescript
// src/apps/admin/web/src/api/client.ts 或 hooks/useAuth.ts

const TOKEN_KEY = 'edgeloop_token'

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY)
}

export function setToken(token: string): void {
  localStorage.setItem(TOKEN_KEY, token)
}

export function clearToken(): void {
  localStorage.removeItem(TOKEN_KEY)
}

export function authHeaders(): Record<string, string> {
  const token = getToken()
  return token ? { Authorization: `Bearer ${token}` } : {}
}
```

---

## 7. 安全设计

| 关注点 | 方案 | 说明 |
|--------|------|------|
| 密码存储 | `bcrypt` hash，salt rounds = 10 | 即使 DB 泄露也无法还原明文 |
| 密码传输 | HTTPS（生产）+ 请求体中传输 | 不放在 URL query 中 |
| JWT 签名 | HS256，密钥长度 ≥ 256 bit | 环境变量 `JWT_SECRET` |
| Token 生命周期 | 24h 过期，无 refresh token（MVP） | 后续增加 refresh token 降低 token 泄露窗口 |
| SQL 注入 | 使用参数化查询（postgres.js） | `pg-writer.ts` 已建立此模式 |
| CSRF | Bearer token 天然免疫 | 非 cookie-based auth，无需额外 CSRF 保护 |
| 密码强度 | 最小长度 ≥ 8 字符 | MVP 不做复杂度（大小写+数字+特殊字符）校验，后续叠加 |
| 登录限流 | MVP 不做 | 后续增加 rate-limit 中间件（复用 sync-engine 的 `http/rate-limit.ts`） |

---

## 8. 迁移路径

### 8.1 从当前状态迁移

```
当前状态:
  环境变量 ORCHESTRATOR_API_KEY
  中间件 requireAuth() 检查 X-API-Key

↓ 并行共存期（开发环境）

新状态:
  环境变量 JWT_SECRET
  中间件 requireAuth() 检查 Bearer token
  兼容模式：JWT_SECRET 未设置时注入 dev-user
```

### 8.2 部署步骤

1. 运行 `002-users.sql` 迁移，创建 `users` 表
2. 执行 seed 脚本创建初始 admin 用户
3. 设置环境变量 `JWT_SECRET`（替换旧的 `ORCHESTRATOR_API_KEY`）
4. 删除旧的环境变量 `ORCHESTRATOR_API_KEY`（确认无依赖后）
5. 前端构建部署（含登录页）

```bash
# 初始 admin 用户 seed
export JWT_SECRET=your-secret
node scripts/seed-admin-user.js  # username=admin, password 从环境变量或交互式输入
```

---

## 9. 实施任务

| # | 任务 | 依赖 |
|---|------|------|
| T1 | 新建 `src/shared/core-types/src/user.ts`：User / UserRole / JwtPayload 类型 + Fastify Request 声明扩展 | 无 |
| T2 | 更新 `src/shared/core-types/src/index.ts`，导出 user 类型 | T1 |
| T3 | 新建 `src/ai-orchestrator/server/migrations/002-users.sql`：users 表 DDL | 无 |
| T4 | 新建 `src/ai-orchestrator/server/src/auth/jwt.ts`：sign / verify 函数 | T1 |
| T5 | 升级 `src/ai-orchestrator/server/src/middleware/auth.ts`：JWT 中间件 + requireRole | T1, T4 |
| T6 | 新建 `src/ai-orchestrator/server/src/routes/auth.ts`：login/logout/me/password 路由 | T4, T5 |
| T7 | 扩展 `src/ai-orchestrator/server/src/index.ts`：注册 auth 路由 + gRPC context 中间件 | T6 |
| T8 | 新建 `src/ai-orchestrator/server/src/db/migrate.ts`：迁移执行 runner | T3 |
| T9 | 新建 `src/ai-orchestrator/server/src/grpc/context.ts`：AsyncLocalStorage + gRPC interceptor | T1 |
| T10 | 新建 `src/ai-orchestrator/server/src/auth/jwt.test.ts`：JWT sign/verify 单元测试 | T4 |
| T11 | 新建 `src/ai-orchestrator/server/src/routes/auth.test.ts`：登录成功/失败、受保护路由拒绝无 token、角色守卫拒绝低权限角色的集成测试 | T5, T6 |
| T12 | 新建 `src/ai-orchestrator/server/src/routes/auth.e2e.test.ts`：完整登录→访问→过期重定向 E2E 测试 | T6, T8 |
| T13 | 新建 `src/apps/admin/web/src/pages/Login.tsx` | T6 |
| T14 | 更新 `src/apps/admin/web/src/App.tsx`：路由守卫 + token 管理 | T13 |
| T15 | 新建 `src/apps/admin/web/src/pages/Users.tsx`：用户管理页 | T7 |
| T16 | 更新 admin web 菜单配置，添加用户管理入口 | T15 |
| T17 | 新建 `scripts/seed-admin-user.ts`：seed 脚本 | T3, T8 |
| T18 | 更新 `.env.example`：添加 `JWT_SECRET` 说明 | T4 |

---

## 10. 依赖与影响分析

### 10.1 对现有代码的影响

| 影响范围 | 变更类型 | 说明 |
|---------|---------|------|
| `shared/core-types/` | 追加文件 | 新增 `user.ts`，无破坏性变更 |
| `ai-orchestrator/server/src/middleware/auth.ts` | 修改 | 替换 API Key 逻辑为 JWT，保留兼容模式 |
| `ai-orchestrator/server/src/index.ts` | 修改 | 注册新路由 + gRPC context 中间件 |
| `ai-orchestrator/server/src/routes/admin.ts` | 修改 | 同步记录写入时附上 `request.user.userId`（`SyncRecord` 已有 `userId` 列预留，当前为 `null`） |
| `apps/admin/web/src/` | 追加文件 + 修改 App.tsx | 新增登录页和用户管理页 |
| 现有 admin routes (admin.ts 等) | 修改（小范围） | 中间件接口兼容（`requireAuth` 函数签名不变）；同步记录关联 userId |
|  `.env` | 追加变量 | 新变量 `JWT_SECRET`，旧变量 `ORCHESTRATOR_API_KEY` 后续移除 |

### 10.2 外部依赖

```jsonc
// 新增依赖 (pnpm add)
{
  "jsonwebtoken": "^9.0.0",     // JWT 签发/校验
  "@types/jsonwebtoken": "^9.0.0",
  "bcrypt": "^5.1.0",           // 密码 hash
  "@types/bcrypt": "^5.0.0"
}
```

---

## 11. 未解决问题（明确延迟）

以下功能在当前 MVP 中不做，列入后续迭代：

- [ ] 用户自主注册 + 邮箱验证
- [ ] 密码重置流程
- [ ] Refresh token / sliding session
- [ ] 登录限流（rate-limit）
- [ ] 密码复杂度校验（大小写+数字+特殊字符）
- [ ] OAuth / SSO 集成
- [ ] 组织/团队管理
- [ ] 审计日志（架构概述 §8 — 独立的 user action audit table）
- [ ] 多因素认证（MFA）
