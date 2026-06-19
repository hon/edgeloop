## 1. 数据迁移脚本

- [ ] 1.1 创建 `scripts/migrate-duckdb-to-pg.ts`：7 张表全量迁移
- [ ] 1.2 实现 crypto 表迁移（kline_crypto）
- [ ] 1.3 实现 A 股表迁移（kline_a, adjust_factor_a, stock_info）
- [ ] 1.4 实现 pytdx 表迁移（pytdx_financial, pytdx_xdxr, pytdx_category）
- [ ] 1.5 迁移后行数校验（每表 DuckDB vs PG 行数对比）

## 2. 执行迁移

- [ ] 2.1 运行全量迁移 + 行数校验通过
- [ ] 2.2 运行精度验证（复用 Phase 0 脚本）

## 3. 移除 DuckDB

- [ ] 3.1 移除 `duckdb` 依赖（sync-engine/package.json + 根 pnpm）
- [ ] 3.2 删除 `db-writer.ts`（DuckDBWriter）
- [ ] 3.3 删除 `local-store.ts`（LocalDataStore）
- [ ] 3.4 清理 Scanner/Orchestrator 中的 DuckDB 引用
- [ ] 3.5 清理 DB_KIND 路由 → 简化为 PG 专用
- [ ] 3.6 清理 tsup config 中的 duckdb 外部依赖
- [ ] 3.7 `data/kline.db` → `data/archive/kline.db.bak`

## 4. 测试与文档

- [ ] 4.1 `pnpm build` 编译通过（无 duckdb 引用）
- [ ] 4.2 `pnpm test` 全量通过
- [ ] 4.3 更新 ADR-001 → ADR-004（DuckDB→PG 决策）
- [ ] 4.4 更新架构总览（移除 DuckDB 路径）
- [ ] 4.5 更新 README（移除 DuckDB 使用示例）
