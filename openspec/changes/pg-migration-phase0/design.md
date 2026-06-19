## Context

当前项目使用 DuckDB 作为本地分析型数据库（`schema.ts` 中 `SCHEMA_SQL` 定义 7 张表）。迁移到 PostgreSQL + TimescaleDB 之前，需要独立的预验证阶段确认：

1. PG schema 的建表 SQL 语法正确、无语法错误
2. 数值类型差异不在可接受范围内产生精度偏差
3. 查询性能在可接受范围内
4. PG 标识符大小写行为与 DuckDB 的差异被正确处理
5. 上游迁移设计文档中 `kline_a` OHLC 列的精度假设被确认

Phase 0 是迁移计划的第一步，所有产出物独立于现有代码，不修改任何现有文件。

## Goals / Non-Goals

**Goals:**
- 搭建 PG + TimescaleDB 本地开发环境（Docker Compose）
- 生成 `001-init.sql` 迁移文件并验证可执行
- 对比 DuckDB vs PG 在 BIGINT 时间范围查询上的性能
- 对比 DECIMAL vs DOUBLE 聚合精度差异
- 验证 PG 标识符大小写敏感性
- 基准测试 TIMESTAMPTZ 转换开销
- 确认 DuckDB 中 `kline_a` OHLC 列的实际存储类型

**Non-Goals:**
- 不实现 PgWriter 或 PgDataStore
- 不修改任何现有 TypeScript 代码
- 不引入 postgres.js 到正式依赖树（仅验证脚本临时使用）
- 不执行实际数据迁移

## Decisions

### D1: 验证脚本用 TypeScript 单文件

所有 6 项验证合并到一个 `scripts/phase0-verify.ts`，通过 CLI 参数选择运行哪些子任务。原因：
- 共享 PG/DuckDB 连接和测试数据生成逻辑
- 避免 6 个独立脚本的启动开销和配置重复
- 输出统一的 JSON/Markdown 报告，方便对比

备选方案：6 个独立 `.ts` 文件 — 更细粒度但配置和连接代码重复度高。

### D2: 测试数据用 JS 生成而非 SQL

使用 TypeScript 生成 100 万行测试数据并批量插入两侧数据库。原因：
- 保证 DuckDB 和 PG 输入完全一致
- 利用现有 `CryptoKlineRow` 接口类型确保数据结构一致
- 比 `generate_series` SQL 更可控（可精细控制数据分布）

### D3: 验证报告输出格式为 Markdown + JSON

同时生成 `phase0-report.md`（人类可读）和 `phase0-report.json`（自动化解析）。原因：
- Markdown 直接可读，方便提交到 PR 作为证据
- JSON 方便后续 Phase 3 精度迁移脚本读取基准值

### D4: Docker Compose 使用固定版本标签

使用 `timescale/timescaledb:latest-pg17`（迁移设计指定），不锁定到具体 digest。原因：
- `pg17` 是 LTS，API 稳定期长
- 锁定到 digest 需要定期手动更新，维护成本高

### D5: 不将 postgres.js 加入正式依赖

`scripts/phase0-verify.ts` 通过运行时动态 `import('postgres')` 使用。如果 PG 未安装，脚本给出明确的安装指引。原因：Phase 0 是验证阶段，不应影响 `sync-engine/package.json` 的依赖声明。

## Risks / Trade-offs

| 风险 | 缓解 |
|------|------|
| Docker 未安装或不可用 | 脚本启动时先检查 `docker info`，给出安装指引 |
| `postgres.js` 未安装导致脚本失败 | 脚本提示 `pnpm add -D postgres` |
| 100 万行数据生成耗时过长 | 提供 `--quick` 模式（10 万行），预估 100 万行 < 5 分钟 |
| DuckDB 和 PG 的 `fetched_at` 列语义不同（`TIMESTAMP` vs `TIMESTAMPTZ`） | 0.5 项专门测量转换开销，0.4 项验证引用方式 |
| Phase 0 报告可能暴露精度偏差 > 0.01% | 记录偏差值，Phase 1 据此调整 `DECIMAL(20,4)` 精度参数 |

## Open Questions

- DuckDB 中 `kline_a` OHLC 列的 `DECIMAL(20,4)` 在内部是否以 IEEE 754 双精度存储？（0.6 任务回答）
- PG 连接池在测试脚本中的最佳大小？（单线程脚本不需要池，用 `max:1`）
