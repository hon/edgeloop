# 实施步骤

## 1. 创建 trading 聚合服务包结构

建立 `src/services/trading/` 目录及所有配置文件，复制 strategies 的构建配置。

**文件清单**：
- `src/services/trading/package.json` — 包信息 `@hon/edgeloop/service-trading`
- `src/services/trading/tsconfig.json` — 同 strategies 模板
- `src/services/trading/tsup.config.ts` — 同 strategies 模板
- `src/services/trading/README.md` — 服务说明与 API 概览
- `src/services/trading/server/` — 空目录，后续步骤创建入口文件

```bash
# 验证：pnpm install 后 pnpm list --filter @hon/edgeloop/service-trading 应正常
pnpm install
pnpm list --filter @hon/edgeloop/service-trading
```

## 2. 迁移 strategies 路由代码

将 `src/services/strategies/server/index.ts` 中的路由逻辑提取为 `src/services/trading/server/strategies.ts`，改为 Fastify plugin 模式。

`server/strategies.ts` 结构：
```typescript
import type { FastifyInstance } from 'fastify'
import postgres from 'postgres'

// 导出为 Fastify plugin，prefix 在外层入口设置
export default async function strategiesRoutes(app: FastifyInstance, opts: { sql: postgres.Sql, defaultUserId: string }) {
  const { sql, defaultUserId } = opts

  // GET /api/strategies
  // POST /api/strategies
  // GET /api/strategies/:id
  // PUT /api/strategies/:id
}
```

> 保留原路由代码中所有 SQL 查询、字段映射、参数校验、错误处理逻辑，仅将 `app.get/post/put` 包装为 plugin 函数。

```bash
# 验证：TypeScript 编译无错误
pnpm --filter @hon/edgeloop/service-trading build
```

## 3. 创建 trading 服务入口

`server/index.ts` — Fastify 入口，注册 strategies 路由模块：

```typescript
import Fastify from 'fastify'
import postgres from 'postgres'
import strategiesRoutes from './strategies'

const PORT = Number(process.env.TRADING_PORT) || 3003
const DATABASE_URL = process.env.DATABASE_URL
if (!DATABASE_URL) { console.error('错误: DATABASE_URL 未设置'); process.exit(1) }
const DEFAULT_USER_ID = process.env.DEFAULT_USER_ID
if (!DEFAULT_USER_ID) { console.error('错误: DEFAULT_USER_ID 未设置'); process.exit(1) }

async function main() {
  const sql = postgres(DATABASE_URL)
  const app = Fastify({ logger: true })

  app.addHook('onRequest', async (request, reply) => {
    reply.header('Access-Control-Allow-Origin', '*')
    reply.header('Access-Control-Allow-Methods', 'GET,POST,PUT,OPTIONS')
    reply.header('Access-Control-Allow-Headers', 'Content-Type')
    if (request.method === 'OPTIONS') return reply.status(204).send()
  })

  app.get('/health', async () => ({ status: 'ok', timestamp: Date.now() }))

  // 注册策略 CRUD 路由，prefix 为 /api
  await app.register(strategiesRoutes, { prefix: '/api', sql, defaultUserId: DEFAULT_USER_ID })

  await app.listen({ port: PORT, host: '0.0.0.0' })
  console.log(`[trading] listening on ${PORT}`)
}

main().catch((err) => { console.error('[trading] fatal:', err); process.exit(1) })
```

```bash
# 验证：编译通过
pnpm --filter @hon/edgeloop/service-trading build
```

## 4. 更新策略路由模块的注册方式

strategy routes 中 routes prefix 由入口 `register` 的 `prefix: '/api'` 管理，策略路由内部路径保持 `/strategies`（不带 `/api`），最终端点 `/api/strategies` 保持一致。

```bash
# 验证：启动服务并测试 API
# 注意：需要 DATABASE_URL 指向有 strategies 表的 PG
TRADING_PORT=3003 DATABASE_URL=postgres://... DEFAULT_USER_ID=dev-user node src/services/trading/dist/index.cjs
curl http://localhost:3003/health
curl http://localhost:3003/api/strategies
```

## 5. 删除旧 strategies 包

移除 `src/services/strategies/` 整个目录。

```bash
rm -rf src/services/strategies/
pnpm install  # 更新 pnpm-lock.yaml
```

```bash
# 验证：pnpm install 无错误，git status 确认 strategies 已删除、trading 已新增
pnpm install
git status
```

## 6. 创建 README

`src/services/trading/README.md` — 参照 scanner/README.md 格式：
- 一句话描述
- 快速开始（含环境变量表）
- API 概览表格
- 关联文档链接

```bash
# 验证：README 内容覆盖所有端点
cat src/services/trading/README.md
```

## 自检清单

- [ ] `pnpm --filter @hon/edgeloop/service-trading build` 编译通过
- [ ] 策略 API 既存行为验证：GET `/api/strategies` 返回原数据
- [ ] `src/services/strategies/` 目录已删除
- [ ] `pnpm install` 无错误
- [ ] README 已创建
