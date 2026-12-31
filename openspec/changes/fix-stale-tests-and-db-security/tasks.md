# Tasks

## 1. 陈旧测试对齐契约

- [x] 1.1 `src/services/scanner/server/scanner-service.test.ts` 的 mock 信号改为 `SignalAssessment` 形状（`factorId: 'rsi-oversold'`、`factorName`、`value`、`confidence`、`evidence: 'RSI=28'`、`params: {}`、`evaluatedAt`），验证：`pnpm --filter @hon/edgeloop-service-scanner test` exit 0
- [x] 1.2 `src/services/scanner/server/scanner-service.ts` 删除 `(s: any)`：`import type { SignalAssessment } from '@hon/edgeloop-types'`，`m.signals.map((s: SignalAssessment) => [s.factorId, s.evidence])`，验证：`pnpm --filter @hon/edgeloop-service-scanner typecheck` exit 0
- [x] 1.3 `src/ai-orchestrator/server/src/routes/admin.test.ts`：mock 删除 `DuckDBWriter`/`OkxAdapter`/`TickFlowAdapter`，新增 `Writer` 类（`initialize`/`close` 为 vi.fn）；sync 用例的 `beforeEach` 设 `process.env.DATABASE_URL`（`afterEach` 还原）；health 用例 `setDb(new Writer('postgres://test:test@localhost:5432/test'))` 并断言 `status/database/backend/config` 新字段，验证：`pnpm --filter @hon/edgeloop-orchestrator test` 中 admin 13 个用例全绿
- [x] 1.4 `src/ai-orchestrator/server/src/routes/market.test.ts`：A 股 mock 行补 `stock_name`，断言 `name` 透传与 `stock_name: null` 时回退 `instrument_id`，验证：`pnpm --filter @hon/edgeloop-orchestrator test` market 6 个用例全绿
- [x] 1.5 `src/strategy-signal/strategy-runner/src/rules/builtin/market-structure-v2.test.ts` 第一个用例改为断言无 CHoCH 保守返回：`value === 0`、`evidence` 含 `震荡区间` 与 `未找到有效CHoCH`，验证：`pnpm --filter @hon/edgeloop-strategy-runner test` 24 文件 / 105 用例全绿
- [x] 1.6 `src/services/live-trading/server/live-trading-service.test.ts` 的「SHALL reject A-stock orders outside trading hours」用例用 `vi.useFakeTimers()` + `vi.setSystemTime(new Date('2026-12-30T18:00:00+08:00'))` 固定时钟，`try/finally` 中 `vi.useRealTimers()`，验证：`pnpm --filter @hon/edgeloop-service-live-trading test` 27 用例全绿
- [x] 1.7 `src/shared/auth/vitest.config.ts` 增加 `passWithNoTests: true`，验证：`pnpm --filter @hon/edgeloop-shared-auth test` exit 0
- [x] 1.8 全量测试暴露另两个空套件包：`src/apps/a-shares/server/package.json`、`src/apps/crypto/server/package.json` 的 `test` 脚本加 `--passWithNoTests`，验证：`pnpm -r --no-bail test` exit 0

## 2. 移除 DATABASE_URL 明文回退

- [x] 2.1 `src/ai-orchestrator/server/src/index.ts` `createDbWriter()`：无 `process.env.DATABASE_URL` 时 `throw new Error('缺少环境变量 DATABASE_URL（必需，用于 PostgreSQL 连接）')`，验证：`grep -n "DATABASE_URL ||" src/ai-orchestrator/server/src/index.ts` 无命中；`pnpm --filter @hon/edgeloop-orchestrator typecheck` exit 0
- [x] 2.2 `src/ai-orchestrator/server/src/routes/admin.ts` 3 处（`/sync/run`、`/sync/run-stream`、`/sync/run-auto`）：删除 `|| 'postgres://ta:ta_dev@...'` 回退，把 `pgUrl` 获取移入 `try` 块内并用 `const pgUrl = process.env.DATABASE_URL; if (!pgUrl) throw new Error('缺少环境变量 DATABASE_URL（必需，用于 PostgreSQL 连接）')`，由既有 `catch` 返回 500，验证：`grep -n "ta_dev" src/ai-orchestrator/server/src/routes/admin.ts` 无命中；admin.test 全绿
- [x] 2.3 `src/data-storage/sync-engine/src/cli.ts` `createWriter()` 同样抛错；验证：`grep -n "ta_dev" src/data-storage/sync-engine/src/cli.ts` 无命中；`pnpm --filter @hon/edgeloop-market-data-sync test` 全绿
- [x] 2.4 `src/strategy-signal/strategy-runner/src/server/index.ts`：无 `DATABASE_URL` 时 `app.log.warn('未设置 DATABASE_URL，DataStore 未初始化，/api/one-shot 将不可用')` 并跳过 `new DataStore`，验证：`grep -n "ta_dev" src/strategy-signal/strategy-runner/src/server/index.ts` 无命中；`pnpm --filter @hon/edgeloop-strategy-runner test` 全绿

## 3. market 500 错误脱敏

- [x] 3.1 `src/ai-orchestrator/server/src/routes/market.ts`：`formatDbError()` 对所有错误返回统一通用文案（不回传 `err.message`/`address`/`port`/`hostname`，未认证路由不泄露数据库信息）；`catch` 中 `console.error('[market] 数据库查询失败:', { code, message })`，验证：market.test 的 500 用例断言 `body.error` 不含 `connection lost` 且全绿

## 4. 全量门禁与审查

- [x] 4.1 全量测试：`pnpm -r --no-bail test` 退出码 0（`test: Failed` 行 0 条），验证：日志中无 `Failed`
- [x] 4.2 全量构建与类型检查：`pnpm typecheck` exit 0
- [x] 4.3 硬编码回退清零：`grep -rn "DATABASE_URL ||" src --include='*.ts' --exclude-dir=node_modules --exclude-dir=dist` 无命中（测试除外）
- [x] 4.4 `openspec validate fix-stale-tests-and-db-security --strict` 通过

## Workflow follow-up

- 审查链：arch-guardian → security-scanner → code-reviewer → knowledge-curator（含 market-symbols 主 spec 更新），通过后合并、归档。
