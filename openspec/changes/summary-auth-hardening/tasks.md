# Tasks — summary-auth-hardening

> 实施顺序：先建 shared/auth 包 → 迁移 orchestrator import → trading 接入 → 测试验证。
> 每步含完整代码与验证命令。完成后统一跑 review 链。

## 1. 新建 `@hon/edgeloop/shared-auth` 包骨架

**上下文**：在 `src/shared/auth/` 创建独立 workspace 包，承载下沉的鉴权代码。需与 core-types 保持一致的构建配置（tsup cjs/esm/dts）。

**操作**：

创建 `src/shared/auth/package.json`：
```json
{
  "name": "@hon/edgeloop/shared-auth",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "main": "./dist/index.cjs",
  "module": "./dist/index.js",
  "types": "./dist/index.d.ts",
  "exports": {
    ".": {
      "types": "./dist/index.d.ts",
      "import": "./dist/index.js",
      "require": "./dist/index.cjs"
    }
  },
  "files": ["dist"],
  "scripts": {
    "build": "tsup",
    "test": "vitest run",
    "typecheck": "tsc --noEmit"
  },
  "dependencies": {
    "@hon/edgeloop-types": "workspace:*",
    "jsonwebtoken": "^9.0.3"
  },
  "devDependencies": {
    "@types/jsonwebtoken": "^9.0.10",
    "@types/node": "^22.19.20",
    "tsup": "^8.4.0",
    "typescript": "^6.0.0",
    "vitest": "^4.0.0"
  }
}
```

创建 `src/shared/auth/tsup.config.ts`（与 core-types 一致）：
```ts
import { defineConfig } from 'tsup'

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['cjs', 'esm'],
  dts: true,
  clean: true,
  splitting: false,
  sourcemap: true,
})
```

创建 `src/shared/auth/tsconfig.json`：
```json
{
  "extends": "../../../tsconfig.json",
  "compilerOptions": {
    "outDir": "dist",
    "rootDir": "src",
    "ignoreDeprecations": "6.0"
  },
  "include": ["src"]
}
```

创建 `src/shared/auth/vitest.config.ts`：
```ts
import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    include: ['test/**/*.test.ts'],
  },
})
```

**验证**：
```bash
pnpm install
pnpm --filter @hon/edgeloop/shared-auth build
```
期望：构建成功，产出 `dist/index.js` / `index.cjs` / `index.d.ts`。

---

## 2. 实现 shared/auth 核心代码

**上下文**：把原 `ai-orchestrator/server/src/auth/jwt.ts` 与 `middleware/auth.ts` 内容下沉，dev 回退用户 ID 改为 `DEFAULT_USER_ID ?? 'dev-user'`，并补 TSDoc。

**操作**：

创建 `src/shared/auth/src/jwt.ts`：
```ts
/**
 * JWT 签发与校验工具。
 *
 * 对称加密（HS256），密钥从环境变量 JWT_SECRET 读取。
 * 过期时间从 JWT_EXPIRES_IN 读取，默认 24h。
 *
 * @see {@link ../../../../openspec/specs/shared--auth/spec.md} 完整设计规范
 */
import jwt from 'jsonwebtoken'
import type { JwtPayload, UserRole } from '@hon/edgeloop-types'

/** 合法角色集合，用于运行时校验 */
const VALID_ROLES: ReadonlySet<string> = new Set(['admin', 'trader', 'analyst', 'user'])

/**
 * 签发 JWT token。
 *
 * @param userId - 用户 ID（对应 User.id）
 * @param role - 用户角色
 * @returns 签发的 JWT 字符串
 * @throws {Error} 若环境变量 JWT_SECRET 未设置或长度不足 32 字符
 */
export function signToken(userId: string, role: UserRole): string {
  const secret = process.env.JWT_SECRET
  if (!secret || secret.length < 32) {
    throw new Error('JWT_SECRET 未配置或长度不足（至少 256-bit / 32 字符）')
  }

  const expiresIn = process.env.JWT_EXPIRES_IN || '24h'

  return jwt.sign(
    { role },
    secret,
    {
      subject: userId,
      expiresIn,
    },
  )
}

/**
 * 校验 JWT token 并返回解析后的 payload。
 *
 * @param token - Bearer token 字符串
 * @returns 解析后的 JWT payload
 * @throws {Error} 若 token 无效、过期、签名错误或角色非法
 */
export function verifyToken(token: string): JwtPayload {
  const secret = process.env.JWT_SECRET
  if (!secret || secret.length < 32) {
    throw new Error('JWT_SECRET 未配置或长度不足')
  }

  const payload = jwt.verify(token, secret) as jwt.JwtPayload

  if (!payload.sub || !payload.iat || !payload.exp) {
    throw new Error('JWT payload 缺失必要字段')
  }

  if (!VALID_ROLES.has(payload.role)) {
    throw new Error(`非法的角色值: ${payload.role}`)
  }

  return {
    sub: payload.sub,
    role: payload.role as UserRole,
    iat: payload.iat,
    exp: payload.exp,
  }
}
```

创建 `src/shared/auth/src/middleware.ts`：
```ts
import type { FastifyReply, FastifyRequest } from 'fastify'
import type { JwtPayload, UserRole } from '@hon/edgeloop-types'
import { verifyToken } from './jwt'

/**
 * 全局 JWT 认证中间件。
 *
 * 从 `Authorization: Bearer <token>` 头提取并校验 JWT。
 * 校验通过后将 `{ userId, role }` 注入 `request.user`。
 *
 * **兼容模式**：若环境变量 `JWT_SECRET` 未设置（开发环境），
 * 自动注入 `{ userId: process.env.DEFAULT_USER_ID ?? 'dev-user', role: 'admin' }`，
 * 所有请求免认证放行。回退用户 ID 可由 `DEFAULT_USER_ID` 配置，
 * 以满足 trader_id (UUID) 外键约束。
 *
 * @param request - Fastify 请求对象
 * @param reply - Fastify 响应对象
 *
 * @example
 * ```typescript
 * app.get('/protected', { preHandler: requireAuth }, handler)
 * ```
 */
export async function requireAuth(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  if (!process.env.JWT_SECRET) {
    if (process.env.NODE_ENV !== 'production') {
      request.user = { userId: process.env.DEFAULT_USER_ID ?? 'dev-user', role: 'admin' }
      return
    }
    return reply.status(500).send({
      code: 'SERVER_CONFIG_ERROR',
      message: '认证服务未配置',
    })
  }

  const header = request.headers.authorization
  if (!header?.startsWith('Bearer ')) {
    return reply.status(401).send({
      code: 'AUTH_MISSING_TOKEN',
      message: '缺少认证令牌',
    })
  }

  const token = header.slice(7)
  try {
    const payload: JwtPayload = verifyToken(token)
    request.user = { userId: payload.sub, role: payload.role }
  } catch {
    return reply.status(401).send({
      code: 'AUTH_INVALID_TOKEN',
      message: '令牌无效或已过期',
    })
  }
}

/**
 * 角色守卫中间件工厂。
 *
 * 在 `requireAuth` 之后执行，校验当前用户的角色是否在允许列表中。
 * 未认证或角色不匹配时返回 403。
 *
 * @param allowedRoles - 允许访问的角色列表
 * @returns Fastify preHandler 函数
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

创建 `src/shared/auth/src/index.ts`：
```ts
export { requireAuth, requireRole } from './middleware'
export { signToken, verifyToken } from './jwt'
export type { JwtPayload, UserRole } from '@hon/edgeloop-types'
```

**验证**：
```bash
pnpm --filter @hon/edgeloop/shared-auth build
pnpm --filter @hon/edgeloop/shared-auth typecheck
```
期望：build + typecheck 均通过。

---

## 3. 迁移 ai-orchestrator 的 import 并删除本地 auth 文件

**上下文**：orchestrator 的 `routes/auth.ts`、`routes/admin.ts`、`routes/engine.ts` 引用 `../auth/jwt` 与 `../middleware/auth`。统一改为 `@hon/edgeloop/shared-auth`，然后删除本地两份源文件。

**操作**：

对以下文件执行 import 路径替换：
- `src/ai-orchestrator/server/src/routes/auth.ts`：
  - `import { signToken } from '../auth/jwt'` → `import { signToken } from '@hon/edgeloop/shared-auth'`
  - `import { requireAuth, requireRole } from '../middleware/auth'` → `import { requireAuth, requireRole } from '@hon/edgeloop/shared-auth'`
- `src/ai-orchestrator/server/src/routes/admin.ts`：
  - `import { requireAuth } from '../middleware/auth'` → `import { requireAuth } from '@hon/edgeloop/shared-auth'`
- `src/ai-orchestrator/server/src/routes/engine.ts`：
  - `import { requireAuth } from '../middleware/auth'` → `import { requireAuth } from '@hon/edgeloop/shared-auth'`
- `src/ai-orchestrator/server/src/auth/jwt.test.ts`：
  - `import { signToken, verifyToken } from './jwt'` → `import { signToken, verifyToken } from '@hon/edgeloop/shared-auth'`
- `src/ai-orchestrator/server/src/middleware/auth.test.ts`：
  - `import { requireAuth, requireRole } from './auth'` → `import { requireAuth, requireRole } from '@hon/edgeloop/shared-auth'`
  - `import { signToken } from '../auth/jwt'` → `import { signToken } from '@hon/edgeloop/shared-auth'`

删除文件：
- `src/ai-orchestrator/server/src/auth/jwt.ts`
- `src/ai-orchestrator/server/src/middleware/auth.ts`

在 `src/ai-orchestrator/server/package.json` 中：
- 从 `dependencies` 移除 `"jsonwebtoken": "^9.0.3"` 与 `"@types/jsonwebtoken": "^9.0.10"`（移至 shared-auth）。
- 在 `dependencies` 新增 `"@hon/edgeloop/shared-auth": "workspace:*"`。

**验证**：
```bash
pnpm install
pnpm --filter @hon/edgeloop/orchestrator test
```
期望：orchestrator 测试全过（auth.test.ts / jwt.test.ts 改用 shared 包）。

---

## 4. services/trading 接入 shared-auth 并改造 summary 路由

**上下文**：summary.ts 当前用 `defaultUserId` 注入。改为 `requireAuth` preHandler + 从 `request.user.userId` 取 `trader_id`。`SummaryRoutesOpts` 去掉 `defaultUserId`。

**操作**：

`src/services/trading/package.json` 的 `dependencies` 新增：
```json
"@hon/edgeloop/shared-auth": "workspace:*"
```

`src/services/trading/server/summary.ts` 改造要点（完整文件，关键变更）：

1. import 顶部新增：
```ts
import { requireAuth } from '@hon/edgeloop/shared-auth'
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
```
（原已有 `FastifyInstance` 引用，确认保留；`FastifyReply`/`FastifyRequest` 若未导入则补）

2. `SummaryRoutesOpts` 改为：
```ts
interface SummaryRoutesOpts {
  sql: SqlClient
}
```

3. 路由函数签名改为 `async (app: FastifyInstance, opts: SummaryRoutesOpts)`，`const { sql } = opts`（去掉 `defaultUserId`）。

4. 所有 summary 路由加 `preHandler: requireAuth`，并把 `WHERE trader_id = ${defaultUserId}` 改为 `WHERE trader_id = ${request.user!.userId}`。
   - 涉及：`/summary/templates` GET、`/summary/templates` POST、`/summary/templates/:id` GET/PUT/DELETE、`/summary` GET/POST、`/summary/:id` GET/PUT/DELETE、`/summary/round-trips` GET。
   - POST `/summary` 内 `VALUES (${request.user!.userId}, ...)` 与 `WHERE id = ${template_id} AND trader_id = ${request.user!.userId}`（取模板时仍用当前用户过滤）。

5. `index.ts` 注册 summary 路由处去掉 `defaultUserId` 注入：
```ts
await app.register(summaryRoutes, {
  prefix: '/api',
  sql,
})
```
（strategies/pretrade 仍保留 `defaultUserId: DEFAULT_USER_ID as string`，本期不动。）

**验证**：
```bash
pnpm --filter @hon/edgeloop/service-trading typecheck
```
期望：typecheck 通过（无 `defaultUserId` 未使用错误，`request.user` 类型来自 shared/core-types 的 FastifyRequest 扩展）。

---

## 5. 新增 trading 越权 403 测试

**上下文**：设计文档 §6 越权场景——trader A 用自身 token 访问 trader B 的模板/总结返回 403。需在 `src/services/trading/server/test/` 补测试。参考现有 `summary.test.ts` 结构。

**操作**：

在 `src/services/trading/server/test/auth-summary.test.ts` 新增（核心场景，含必要 setup）：

```ts
import { buildApp } from '../test-helpers' // ponytail: 若现有 summary.test.ts 有 app 构建helper则复用，否则内联
import { signToken } from '@hon/edgeloop/shared-auth'

// 两个不同 trader 的 UUID（dev 无 DB FK 校验时仅作字符串区分）
const TRADER_A = '11111111-1111-1111-1111-111111111111'
const TRADER_B = '22222222-2222-2222-2222-222222222222'

describe('summary 越权隔离', () => {
  it('trader A 访问 trader B 的模板返回 403', async () => {
    const tokenA = signToken(TRADER_A, 'trader')
    const tokenB = signToken(TRADER_B, 'trader')
    // 先用 B 建一个模板
    const create = await app.inject({
      method: 'POST',
      url: '/api/summary/templates',
      headers: { Authorization: `Bearer ${tokenB}` },
      payload: { name: 'B 的模板', fields: [] },
    })
    const bTplId = create.json().id
    // A 用自己 token 访问 B 的模板
    const res = await app.inject({
      method: 'GET',
      url: `/api/summary/templates/${bTplId}`,
      headers: { Authorization: `Bearer ${tokenA}` },
    })
    expect(res.statusCode).toBe(403)
  })

  it('trader A 访问 trader B 的总结返回 403', async () => {
    const tokenA = signToken(TRADER_A, 'trader')
    const tokenB = signToken(TRADER_B, 'trader')
    // 假设已存在 B 的一份总结 id
    const bSummaryId = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'
    const res = await app.inject({
      method: 'GET',
      url: `/api/summary/${bSummaryId}`,
      headers: { Authorization: `Bearer ${tokenA}` },
    })
    expect(res.statusCode).toBe(403)
  })

  it('无 token 访问返回 401', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/summary/templates' })
    expect(res.statusCode).toBe(401)
  })
})
```

> **ponytail**：测试依赖 trading 服务能构造带 `requireAuth` 的 Fastify app。若现有 `summary.test.ts` 用 `DEFAULT_USER_ID` 直连真实 PG，本测试需同样准备两个 trader 行（或 mock sql）。优先复用现有 test 的 app 构建方式，仅补充 JWT 注入与 403 断言。

**验证**：
```bash
pnpm --filter @hon/edgeloop/service-trading test
```
期望：越权 403 用例通过，现有 summary 测试不回归（dev 回退用 DEFAULT_USER_ID 仍覆盖无 JWT 路径）。

---

## 6. 全量验证与文档同步

**上下文**：确认三处包均通过，且无分层回归。

**操作**：
```bash
pnpm --filter @hon/edgeloop/shared-auth build
pnpm --filter @hon/edgeloop/shared-auth test
pnpm --filter @hon/edgeloop/orchestrator test
pnpm --filter @hon/edgeloop/service-trading test
pnpm -r typecheck 2>/dev/null || true
```

**自检清单**：
- [ ] spec coverage：`shared--auth` 三 requirement + `summary-core` MODIFIED 三 + ADDED 一，均有场景覆盖
- [ ] placeholder scan：无 `// TODO` 留空
- [ ] type consistency：`request.user.userId` 在 trading 与 orchestrator 一致（来自 core-types）
- [ ] 依赖一致性：`jsonwebtoken` 仅出现在 shared-auth 的 package.json

**验证**：以上命令全绿即完成 Phase C 实施，进入 review 链（arch-guardian → security-scanner → code-reviewer → knowledge-curator）。
