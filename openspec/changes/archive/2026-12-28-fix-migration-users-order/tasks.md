# Tasks

## 1. 统一 users 表迁移到 sync-engine 迁移目录

- [x] 1.1 新增 `src/data-storage/sync-engine/migrations/000-users.sql`，内容与现有 `users` DDL 一致且幂等（`CREATE TABLE IF NOT EXISTS users ...` 及两个 `CREATE INDEX IF NOT EXISTS`）。验证：文件存在，且 `ls src/data-storage/sync-engine/migrations/*.sql | sort` 中它排在 `001-init.sql` 之前。
  ```sql
  -- 000-users.sql: 用户身份表（编排层与交易层共享）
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
      organization_id UUID,
      metadata        JSONB DEFAULT '{}',
      created_at      TIMESTAMPTZ  NOT NULL DEFAULT now(),
      updated_at      TIMESTAMPTZ  NOT NULL DEFAULT now(),
      last_login_at   TIMESTAMPTZ
  );

  CREATE INDEX IF NOT EXISTS idx_users_username ON users (username);
  CREATE INDEX IF NOT EXISTS idx_users_role     ON users (role);
  ```

- [x] 1.2 删除 `src/ai-orchestrator/server/migrations/002-users.sql`，并移除 `src/ai-orchestrator/server/src/index.ts` 的 `initDB()` 中手工读取并执行 `002-users.sql` 的代码块，将 `node:fs` 导入改为 `import { existsSync } from 'node:fs'`（`instance.initialize()` 已负责全部迁移）。验证：`grep -rn "002-users" src scripts` 无结果（或只剩历史文档外无代码引用），`pnpm --filter @hon/edgeloop/orchestrator typecheck` 通过。

- [x] 1.3 更新 `scripts/seed-admin-user.ts` 读取 `src/data-storage/sync-engine/migrations/000-users.sql`，移除对已删除 `002-users.sql` 的引用。验证：`grep -n "000-users.sql" scripts/seed-admin-user.ts` 命中，且文件中不再出现 `002-users.sql`。

## 2. 修复测试中的迁移执行与导入路径

- [x] 2.1 修改 `src/market-interface/data/test/data-store.integration.test.ts` 的 `beforeAll`：不再硬编码 `001-init.sql`，改为扫描 `src/data-storage/sync-engine/migrations/` 下所有 `.sql` 并排序执行。
  ```ts
  const migrationsDir = path.resolve(
    __dirname, '..', '..', '..', 'data-storage', 'sync-engine', 'migrations',
  )
  const testSql = postgres(TEST_DB_URL)
  const files = fs.readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort()
  for (const file of files) {
    await testSql.unsafe(fs.readFileSync(path.join(migrationsDir, file), 'utf-8'))
  }
  await testSql.end()
  ```
  验证：`pnpm --filter @hon/edgeloop/market-data test -- test/data-store.integration.test.ts` 通过（需 Docker PG 运行中）。

- [x] 2.2 修改 `src/data-storage/sync-engine/test/writer.test.ts` 的动态导入路径 `../src/sink/pg-writer` 为 `../src/sink/writer`。验证：`pnpm --filter @hon/edgeloop/market-data-sync test -- test/writer.test.ts` 通过。

## 3. 验证集成测试与回归

- [x] 3.1 运行 `pnpm --filter @hon/edgeloop/market-data-sync test`，确认 `test/writer.test.ts` 与 `test/writer.integration.test.ts` 均通过，且不再出现 `relation "users" does not exist` 或 `/src/sink/pg-writer` 错误。验证：命令退出码 0。
- [x] 3.2 运行 `pnpm --filter @hon/edgeloop/market-data test`，确认 `data-store.integration.test.ts` 7 个测试不再 skipped 且通过。验证：命令退出码 0。
- [x] 3.3 运行全量 `pnpm -r --no-bail test`，确认 `market-interface/data` 与 `data-storage/sync-engine` 的数据库迁移失败已消除，且未新增其他失败。验证：记录剩余失败仅为已知的包名解析/业务断言/无测试文件问题。

## Workflow follow-up

- 按项目要求执行审查链（arch-guardian → security-scanner → code-reviewer → knowledge-curator）后再合并。
- 归档本 change。
