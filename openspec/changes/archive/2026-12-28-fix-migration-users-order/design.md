# Design

## Context

See `proposal.md - Why`.

当前迁移执行机制（commit 历史中已按 lesson-036 修复）会在 `Writer.initialize()` 与 `pnpm db:migrate` 中扫描 `src/data-storage/sync-engine/migrations/*.sql` 并按 `NNN-` 前缀排序执行。但迁移序列中存在一个跨目录依赖：

- `001-init.sql` 的 `strategies` 表声明 `user_id UUID NOT NULL REFERENCES users(id)`。
- `users` 表的 DDL 位于 `src/ai-orchestrator/server/migrations/002-users.sql`，仅由 orchestrator 启动代码和 seed 脚本单独执行。
- 全新数据库上先执行 `001-init.sql` 时 `users` 表尚不存在，导致迁移失败。

同时，`market-interface/data/test/data-store.integration.test.ts` 仍然硬编码只执行 `001-init.sql`，`writer.test.ts` 导入了不存在的 `../src/sink/pg-writer`。

## Goals / Non-Goals

**Goals:**

- 让全新数据库按序执行 sync-engine 迁移时一次成功（含 `users` → `strategies` 外键依赖）。
- 让 `users` 表 DDL 只有一份真相源。
- 让集成测试不再硬编码单个迁移文件。
- 修复 `writer.test.ts` 的无效导入路径。

**Non-Goals:**

- 不改变 `Docker Compose` 端口、账号或数据库名。
- 不调整 `001-init.sql` 中其他表结构，不执行 `db:reset` 或清理现有数据。
- 不处理 `writer.test.ts` 之外的其他失败测试（包名解析、业务断言等留待后续独立 change）。
- 不处理尚未完成的 `add-exchange-market-tables` 变更。

## Decisions

### 决策 1：将 users DDL 迁移到 sync-engine 迁移目录的首位 `000-users.sql`

选择：在 `src/data-storage/sync-engine/migrations/` 新增 `000-users.sql`（内容为现有 `users` 表 DDL + 索引，保持幂等），排在 `001-init.sql` 之前。

理由：

- 迁移执行端（`Writer.initialize()`、`pnpm db:migrate`、集成测试）都统一扫描该目录；新增 `000-users.sql` 后无需改执行端即可保证顺序。
- 与 `001` 中 `strategies` 的外键声明同属一个迁移序列，消除跨目录隐式依赖。
- 文件前缀 `000-` 明确表达“先于 001 初始化表”。

备选方案：

- 把 `users` 建表直接合并进 `001-init.sql`：可行但会让 orchestrator 领域表混入 init 脚本，且后续难以区分迁移来源；否决。
- 只修改测试先手工执行 orchestrator 的 `002-users.sql`：仅修测试，生产/开发环境的 `db:migrate` 仍会在全新库失败；否决。

### 决策 2：删除 orchestrator 中的重复迁移，统一由 Writer.initialize() 执行

选择：

- 删除 `src/ai-orchestrator/server/migrations/002-users.sql`。
- 移除 `src/ai-orchestrator/server/src/index.ts` 中 `initDB()` 里手工读 `002-users.sql` 的逻辑；`instance.initialize()` 已经扫描并执行 `000-users.sql`。
- 更新 `scripts/seed-admin-user.ts`，改为读取 `src/data-storage/sync-engine/migrations/000-users.sql`（保持幂等、可独立运行）。

理由：两份相同的 DDL 会随 schema 演进漂移；保留 orchestrator 侧文件仍会让“唯一真相源”失效。统一由 Writer 扫描迁移目录是 lesson-036 的直接延续。

备选方案：保留 002-users.sql 并在 orchestrator 启动时继续执行，仅额外加 000-users.sql——会留下重复真相源；否决。

### 决策 3：集成测试扫描完整迁移目录

选择：`data-store.integration.test.ts` 使用 `fs.readdirSync(migrationsDir).filter(f => f.endsWith('.sql')).sort()` 依次执行全部迁移，替换硬编码的 `001-init.sql`。

理由：与 `Writer.initialize()` 及 `pnpm db:migrate` 行为一致，未来新增迁移无需再改测试；`writer.integration.test.ts` 已经走 `Writer.initialize()`，无需改动。

### 决策 4：修复 writer.test.ts 导入路径

`../src/sink/pg-writer` 文件不存在，实际实现为 `../src/sink/writer.ts`；改为 `../src/sink/writer` 并验证 mock 测试通过。

## Risks / Trade-offs

| 风险 | 缓解 |
|------|------|
| 已有数据库已经存在 `users` 表 | 新迁移使用 `CREATE TABLE/INDEX IF NOT EXISTS`，重复执行安全 |
| 删除 `src/ai-orchestrator/server/migrations/002-users.sql` 可能影响外部脚本/文档引用 | 变更前全仓 grep `002-users`，同步更新代码引用；docs/superpowers 历史设计文档保持记录或同步路径说明，由 knowledge-curator 收尾 |
| 忘记在 `packages` 构建产物中包含 `000-users.sql` | `Writer.initialize()` 会回退到 `process.cwd()/src/data-storage/sync-engine/migrations`；验证 `pnpm --filter @hon/edgeloop/market-data-sync` 构建与测试 |
| 误跑 `pnpm db:reset` 破坏本地开发数据 | 验证只用临时测试数据库（集成测试自行 CREATE/DROP），不执行 reset |

## Migration Plan

1. 新增 `000-users.sql` 并删除旧 `002-users.sql`，更新调用方与 seed 脚本。
2. 更新集成测试迁移扫描与 `writer.test.ts` 导入路径。
3. 运行 `pnpm --filter @hon/edgeloop/market-data-sync test` 与 `pnpm --filter @hon/edgeloop/market-data test` 验证；如仅依赖该修复，再跑完整测试套件确认剩余失败不会新增。
4. 回滚方案：还原上述文件改动即可；`000-users.sql` 对已有数据库无副作用。
