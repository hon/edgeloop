## Context

`services/trading` 聚合三个路由模块：`strategies`（策略 CRUD）、`pretrade`（盘前检查 CRUD）、`summary`（交易总结）。Phase C 第一部分（`summary-auth-hardening`，已归档）已完成 `summary` 的 Bearer JWT 鉴权 + 越权 403 隔离，但 `strategies` / `pretrade` 仍是无鉴权的"共享 owner"模式——所有人通过 `DEFAULT_USER_ID` 注入共享同一身份，越权访问无任何拦截。

**深潜纠正的关键事实**（评审阶段已查证，与原草案假设不同）：
- `strategies.user_id` 在数据库真相源（`src/data-storage/sync-engine/migrations/001-init.sql:184` 与 `src/data-storage/sync-engine/src/sink/schema.ts:235`）**已是 `UUID NOT NULL REFERENCES users(id)`**。建表权归 sync-engine，跨服务 FK 依赖 `ai-orchestrator/server/migrations/002-users.sql` 的 `users` 表，均早已建立。
- 但 `src/services/trading/server/strategies.ts` 代码仍在用 `defaultUserId`（默认 `'dev-user'` 字符串）写入 `user_id` → 与 UUID 列类型/FK 冲突，**dev 默认配置下 INSERT 失败**（实时 bug）。
- `pretrade_*.user_id` 在 `pretrade.ts` 内联 DDL 仍是 `VARCHAR(128) NOT NULL DEFAULT ''`，**无 FK**——这是真正需要升 UUID 的地方。
- `scripts/seed-admin-user.ts` 只 seed `admin` 用户，没有 `'dev-user'` 也没有任何 seed UUID 用户；`.env.example` 误导写"留空即注入 dev-user"。
- `summary.ts` 已实现完整的 404/403 拆分模式，可作为直接参照。

本变更将 `strategies` / `pretrade` 对齐到 `summary` 的鉴权模式，并根治 dev UUID 写入失败。

## Goals / Non-Goals

**Goals:**
- `strategies` / `pretrade` 路由接入 `requireAuth`，`owner` 从 `request.user.userId`（UUID）解析。
- 两个模块的单资源路由拆 404（不存在）/403（存在但 owner 不符），与 summary 同构。
- `pretrade_*.user_id` 列由 `VARCHAR(128)` 升 `UUID REFERENCES users(id)`。
- 根治 dev UUID 写入失败的现状 bug（seed 用户 + `DEFAULT_USER_ID` 配置）。
- 补越权 403 测试（mock `sql` + JWT 双 trader）。

**Non-Goals:**
- 不改建 `strategies` 建表（已是 UUID FK，位于 sync-engine，本变更不碰）。
- 不新建 trading 侧 migrations 目录（FK 父表 `users` 已存在；`pretrade` 改的是自身内联 DDL）。
- 不动 `strategy_id`（`VARCHAR(128)` 业务主键 + 软引用）的规范化——属独立后续议题。
- 不动 `summary` 模块（已完成）。

## Decisions

### 1. 复用 `summary` 的鉴权模式，而非自创
`requireAuth` 已下沉到 `@hon/edgeloop/shared-auth`，`summary.ts` 已验证"mock `sql` + JWT 双 trader"测试模式可绕过环境软链限制。strategies/pretrade 直接套用，边际成本最低。

### 2. `strategies` 只改代码、不改建表
DDL 已是 `UUID REFERENCES users(id)`，本变更只让路由代码从 `request.user.userId` 取 UUID 写入、并补 owner 过滤。避免重复建表/迁移。

### 3. `pretrade` 改内联 DDL 升 UUID+FK
`pretrade.ts` 在运行时 `CREATE TABLE IF NOT EXISTS` + 多个 `ADD COLUMN IF NOT EXISTS`。升级方式：将 `user_id` 列定义改为 `UUID NOT NULL DEFAULT '...'` 不行（UUID 无合理默认值且需 FK）——改为 `UUID REFERENCES users(id)`。但存量 `VARCHAR` 列不能原地 `ALTER TYPE` 到 UUID（除非数据全合规），故采用：
- 新部署（空库 / `db:reset`）：直接以内联 DDL 创建为 `UUID` 列。
- 存量库：提供一次性 ALTER——先 `ALTER TABLE ... ALTER COLUMN user_id TYPE UUID USING user_id::uuid`（仅当现有行全是合法 UUID 或需先清洗 `'dev-user'`/`''` 行）；`''` 行需先 UPDATE 为 seed 用户 UUID 或置为 NULL（列需允许 NULL 或先填充）。
- 幂等兼容：保留 `ADD COLUMN IF NOT EXISTS` 语句但与之互斥——实际以建表 DDL 为准，旧 `ADD COLUMN VARCHAR` 语句在列已存在时 `IF NOT EXISTS` 自动跳过。

### 4. dev seed 用户根治 UUID 写入失败
`scripts/seed-admin-user.ts` 增加 seed 一个 `username` 对应 dev 用途的 UUID 用户（可复用 `admin` 的 UUID，或新增 `dev-user` 用户）。`.env.example` 与 `src/services/trading/README.md` 改为明确"dev `DEFAULT_USER_ID` 必须设为 `users` 表中存在的 UUID"，删除"留空注入 dev-user"的错误暗示。

### 5. 范围：strategies + pretrade 同 change 一次做完
两模块同属一个安全边界补齐，拆分反而增加评审上下文切换。pretrade 含 DDL、strategies 纯代码，但工作量均可控。

## Risks / Trade-offs

| 风险 | 缓解 |
|------|------|
| 存量 `pretrade` 的 `'dev-user'`/`''` 行 ALTER TYPE 到 UUID 失败 | 迁移前先 `UPDATE` 这些行到 seed 用户 UUID（或 NULL + 列允许 NULL）；提供回滚 ALTER 脚本 |
| dev 未配 `DEFAULT_USER_ID` 为 UUID，写完仍写不进 | seed 脚本 + 文档双管齐下；tasks 含"验证 dev 可写入"步骤 |
| `strategies` 路由改 owner 过滤后，存量（本就写不进的）空数据无影响 | 已确认 UUID 列下存量基本为空，迁移影响极小 |
| 跨服务 FK：`pretrade` 升 UUID 后依赖 `users` 已存在 | `users` 由 ai-orchestrator `002-users.sql` 建，部署顺序已成立（sync-engine 的 `strategies` FK 早已依赖它） |
| 前端 `strategies-api.ts` / `pretrade-api.ts` 不带 token | 本次仅后端路由 + 鉴权；前端 token 注入属独立议题，本期不动（开发兼容模式免认证仍可用） |

## Migration Plan

1. 部署顺序：`ai-orchestrator/002-users.sql`（已存在）→ sync-engine `001-init.sql`（已存在，含 `strategies` UUID FK）→ 本变更 `pretrade` 内联 DDL 升 UUID。无新增迁移文件，顺序依赖已满足。
2. 存量 `pretrade` 库升级：执行一次性 ALTER（清洗 `'dev-user'`/`''` 行 → 升 UUID 列）。空库 / `db:reset` 无需此步（内联 DDL 直接建对）。
3. dev 环境：运行 `scripts/seed-admin-user.ts` 确保 seed 用户存在；配置 `.env` 的 `DEFAULT_USER_ID` 为该 UUID。
4. 回滚：pretrade 列回退 VARCHAR（数据已为 UUID，需 `USING user_id::text`）；代码回退到 `defaultUserId` 注入（但会重新引入越权风险，仅紧急用）。

## Open Questions

- 存量 `pretrade` 的 `'dev-user'`/`''` 行归并到 seed 用户还是标记孤儿？→ 建议归并到 seed 用户（与 dev `DEFAULT_USER_ID` 同一 UUID），保持数据可见。
- strategies/pretrade 是否拆成两个子 change？→ 本设计按一个 change 推进；若评审要求拆分可再议。
