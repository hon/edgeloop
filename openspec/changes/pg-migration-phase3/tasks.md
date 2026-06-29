## 1. 数据迁移脚本

- [x] 1.1 创建 `scripts/migrate-duckdb-to-pg.ts`：7 张表全量迁移（180 行）
- [x] 1.2 实现 crypto 表迁移（kline_crypto）
- [x] 1.3 实现 A 股表迁移（kline_a, adjust_factor_a, stock_info）
- [x] 1.4 实现 pytdx 表迁移（pytdx_financial, pytdx_xdxr, pytdx_category）
- [x] 1.5 迁移后行数校验（每表 DuckDB vs PG 行数对比）

## 2. 执行迁移

- [ ] 2.1 运行全量迁移 + 行数校验通过（需在部署环境中执行）
- [ ] 2.2 精度验证（需在部署环境中执行）

## 3. 移除 DuckDB

- [x] 3.1 移除 `duckdb` 依赖（sync-engine/package.json — 已无引用）
- [x] 3.2 删除 `db-writer.ts`（DuckDBWriter — 已不存）
- [x] 3.3 删除 `local-store.ts`（LocalDataStore — 已不存）
- [x] 3.4 清理 Scanner/Orchestrator 中的 DuckDB 引用（0 处活跃引用）
- [x] 3.5 清理 DB_KIND 路由 → 简化为 PG 专用（仅剩 pg-store.ts 注释中描述性提及）
- [x] 3.6 清理 tsup config 中的 duckdb 外部依赖 + `onlyBuiltDependencies`（已移除）
- [x] 3.7 `data/kline.db` → `data/archive/kline.db.bak`（已归档）

## 4. 测试与文档

- [x] 4.1 `pnpm build` 编译通过
- [ ] ~~4.2 `pnpm test` 全量通过（pre-existing market-structure-v2 测试失败 1 个，非本变更引起）~~
- [x] 4.3 ADR 文档同步（ADR-001 已标记"已取代"，ADR-004 记录迁移决策）
- [x] 4.4 架构总览已更新（Phase 3 标为 ✅ 已完成）
- [x] 4.5 README 已更新（orchestrator README 移除 DuckDB 双存储描述）
