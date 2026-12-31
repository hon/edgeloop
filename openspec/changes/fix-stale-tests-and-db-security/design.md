# Design

## Context

见 proposal.md — Why。根因已逐项定位（只读调查）：

- `scanner-service.test.ts` 的 mock 信号用 `ruleId`/`ruleName`/`verdict`，而共享契约 `SignalAssessment`（`src/shared/core-types/src/one-shot.ts`）只有 `factorId`/`factorName`/`value`/`confidence`/`evidence`/`params`/`evaluatedAt`；实现 `scanner-service.ts:43` 已按 `factorId` 取键。
- `admin.test.ts` 的 `vi.mock('@hon/edgeloop-market-data-sync')` 仍按 DuckDB 时代导出 `DuckDBWriter`，现模块导出 `Writer`；`routes/admin.ts` 的 `/sync/run`、`/sync/run-auto` 用 `new Writer(pgUrl)` → mock 下 `Writer` 为 `undefined` → TypeError → 500。`/sync/health` 现返回 `{ status, database, backend, config }` 且依赖 `db.ts` 的模块级实例（测试未注入）→ 503。
- `market.ts` 自 `feb1cdc` 起 A 股返回 `name`，`c6ce641` 起改查 `stock_info`；测试与 spec 未更新。
- `market-structure-v2.ts` 自 `e466c9b` 起无 CHoCH 时返回 `buildOutputFallback`（value 0，evidence `震荡区间（N个摆动点，未找到有效CHoCH）`）；测试仍断言 v1 的「全量分析」。
- `live-trading-service.test.ts` 用真实 `new Date()` 判断 A 股时段，A 股交易时段内运行必然失败（今天 09:42 实测失败）。
- `shared/auth/vitest.config.ts` `include: test/**/*.test.ts`，但包内无任何测试文件 → vitest 以退出码 1 结束。
- `DATABASE_URL` 明文回退 6 处：`ai-orchestrator/server/src/index.ts:98`、`routes/admin.ts:659,810,912`、`sync-engine/src/cli.ts:178`、`strategy-runner/src/server/index.ts:45`。
- `market.ts` `formatDbError` 对未知错误返回 `err.message` 原文给客户端。

## Goals / Non-Goals

**Goals:**

- `pnpm -r --no-bail test` 中上述 5 个包全部通过（integration 排除在外）。
- 运行时代码不再含 `DATABASE_URL` 明文凭据回退；market 500 不泄露内部错误。
- 不改任何生产业务逻辑语义（除上述安全修复）。

**Non-Goals:**

- 不重写 `isTradingHours` 为可注入时钟（测试用 fake timers 即可）。
- 不删除 `DuckDBWriter` 等遗留导出，不改 `sync-engine` 导出面。
- 不处理其他治理债（跨层依赖、fastify devDependency 等）。

## Decisions

### D1：陈旧测试按现状契约重写，不动实现

实现均有明确提交意图，测试才是漂移方：

| 测试 | 改法 |
|------|------|
| `scanner-service.test.ts` | mock 信号改为 `SignalAssessment` 形状（`factorId: 'rsi-oversold'` 等）；顺带 `scanner-service.ts:43` 的 `(s: any)` → `(s: SignalAssessment)`，并在 `scanner-service.ts` `import type { SignalAssessment } from '@hon/edgeloop-types'` |
| `admin.test.ts` mock | 导出 `Writer` 类（`initialize`/`close` 为 vi.fn），删除未使用的 `DuckDBWriter`/`OkxAdapter`/`TickFlowAdapter` |
| `admin.test.ts` sync 测试 | `beforeEach` 设 `process.env.DATABASE_URL = 'postgres://test:test@localhost:5432/test'`，`afterEach` 恢复原值（D7 后 route 需要它） |
| `admin.test.ts` health 测试 | 前置 `import { setDb } from '../db'`，`setDb(new Writer('...'))`；断言 `status === 'ok'`、`database === 'connected'`、`backend === 'postgresql'`、`config === 'readable'` |
| `market.test.ts` A 股用例 | mock 行改为 `{ instrument_id: '600519', stock_name: '贵州茅台' }` + `{ instrument_id: '000001', stock_name: null }`，断言 `name` 分别透传与回退 `instrument_id` |
| `market.test.ts` 500 用例 | 断言 `body.error` 不含 `connection lost`（不泄露原始 message） |
| `market-structure-v2.test.ts` | 用例名改为「无 CHoCH 时保守返回震荡区间」；断言 `value === 0`、`evidence` 含 `震荡区间` 与 `未找到有效CHoCH` |
| `live-trading-service.test.ts` | 该用例 `vi.useFakeTimers()` + `vi.setSystemTime(new Date('2026-12-30T18:00:00+08:00'))`（上海 18:00 非交易时段），`finally { vi.useRealTimers() }` |
| `shared/auth/vitest.config.ts` | `passWithNoTests: true` |

备选：给 live-trading 注入时钟依赖 → 改生产接口，过大；fake timers 是标准做法。否决。

### D2：`DATABASE_URL` 缺失的分类处理

| 位置 | 缺失行为 |
|------|---------|
| `ai-orchestrator/server/src/index.ts` `createDbWriter()` | throw `new Error('缺少环境变量 DATABASE_URL（必需，用于 PostgreSQL 连接）')`；`main()` 启动失败 |
| `ai-orchestrator/server/src/routes/admin.ts`（3 处） | 把 `pgUrl` 声明移入 `try` 首行，`process.env.DATABASE_URL` 缺失则 throw；由现有 catch 返回 500 `message` 含 `DATABASE_URL`，`finally` 释放锁 |
| `sync-engine/src/cli.ts` `createWriter()` | throw 同上，`main()` 现有 `.catch` 打印并 `process.exit(1)` |
| `strategy-runner/src/server/index.ts` | `const pgUrl = process.env.DATABASE_URL`；无则 `app.log.warn('未设置 DATABASE_URL，DataStore 未初始化，/api/one-shot 将不可用')`，`store` 保持 `undefined` |

不抽取跨包共享 helper：四处各 2–3 行，新建共享模块不划算（ponytail）。TSDoc 示例与测试夹具中的 `ta_dev` 保留（非运行时代码）。

### D3：market 500 响应

`/api/v1/market/symbols` 无鉴权，`formatDbError()` 对**所有**错误返回同一条通用文案 `数据库连接或查询异常，请检查 PostgreSQL 是否正常运行`（不回传 `err.message`、主机、端口）；`catch` 里 `console.error('[market] 数据库查询失败:', { code, message })` 只记录脱敏字段。

> 安全扫描意见（采纳）：原方案保留 ECONNREFUSED/ENOTFOUND 的 `address:port`/`hostname` 提示，但对未认证路由仍属信息泄露，改为统一通用文案。

## Risks / Trade-offs

- [移除 `DATABASE_URL` 回退后，未配 `.env` 的本机/CI 启动会失败] → 仓库根有 `.env`（含 `DATABASE_URL`），orchestrator 已 `dotenv.config`；sync-engine CLI 需外部 env（原有用法）。这是本次期望的 fail-fast 行为。
- [admin health 测试用 `setDb` 注入后模块级 db 残留，可能影响同文件后续用例] → health 是文件最后一个 describe；`afterEach` 关闭 app，无其他用例读 `getDb`。
- [fake timer 用例被 `vi.useRealTimers` 遗漏会污染同文件其他用例] → 用 `try/finally` 包裹。
- [scanner 的 `(s: any)` 改为强类型可能在 `OneShotResult` 与运行时形状不一致处暴露新类型错误] → 类型来源于共享 `SignalAssessment`，`typecheck` 会验证。

## Migration Plan

单 PR 完成；无数据迁移。回滚 = revert merge commit。归档时把 `global--database-url-config` 并入主 specs，并更新 `ai-orchestrator--server--market-symbols`。
