# @hon/edgeloop-shared-auth

跨层共享的 JWT 鉴权模块。提供 token 签发/校验与 Fastify 认证中间件，供 ai-orchestrator、services/trading 等上层服务复用，避免鉴权逻辑在多处重复实现。

## 快速开始

```ts
import Fastify from 'fastify'
import { requireAuth, signToken } from '@hon/edgeloop-shared-auth'

const app = Fastify()

// 受保护路由
app.get('/protected', { preHandler: requireAuth }, async (request) => {
  return { userId: request.user!.userId }
})

// 签发 token（密钥从 JWT_SECRET 读取，至少 32 字符）
const token = signToken('user-uuid', 'trader')
```

## API 概览

| 导出 | 类型 | 说明 |
|------|------|------|
| `signToken(userId, role)` | `(userId: string, role: UserRole) => string` | 签发 HS256 JWT，subject 为 userId |
| `verifyToken(token)` | `(token: string) => JwtPayload` | 校验 JWT，返回 `{ sub, role, iat, exp }`，失败抛错 |
| `requireAuth` | `(req, reply) => Promise<void>` | Fastify preHandler，从 `Authorization: Bearer` 解析并注入 `request.user` |
| `requireRole(...roles)` | `(...roles: UserRole[]) => preHandler` | 角色守卫工厂，未授权返回 403 |

> **类型增强**：`FastifyRequest.user` 的 TypeScript 模块增强由本包 `middleware.ts` 唯一提供（`@hon/edgeloop-types` 不依赖 fastify）。消费方直接依赖本包即可获得 `request.user` 强类型。

> **兼容模式**：`JWT_SECRET` 未设置且非生产环境时，`requireAuth` 自动注入 `{ userId: DEFAULT_USER_ID ?? 'dev-user', role: 'admin' }`，所有请求免认证放行。

## 关联文档

- [shared--auth 设计规范](../../../openspec/specs/shared--auth/spec.md)
- [系统架构总览 — 分层依赖规则](../../../openspec/specs/global/architecture-overview.md)
