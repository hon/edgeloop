## 1. PgDataStore 实现

- [x] 1.1 创建 `src/market-interface/data/src/pg-store.ts`：PgDataStore 类（296 行）
- [x] 1.2 实现 `query()` — crypto K 线查询（postgres.js 模板字符串）
- [x] 1.3 实现 `query()` — A 股 K 线查询路由（按日期路由）
- [x] 1.4 实现 `batch()` — 批量查询（Promise.all 并发）
- [x] 1.5 实现 `getAvailableSymbols()` — 聚合交易对列表（支持按 source/kind 过滤）
- [x] 1.6 实现 `getSyncStatus()` — 同步状态查询（crypto + a-stock 聚合）
- [x] 1.7 添加 `postgres` 依赖到 `market-interface/data/package.json`
- [x] 1.8 在 `market-interface/data/src/index.ts` 导出 PgDataStore

## 2. Scanner 适配（架构已演进）

- [x] ~~2.1-2.4 原计划 SQL 方言迁移和 createDataStore 工厂~~ — Scanner 已重构为委托 Strategy Runner（HTTP），不再直接查询 DB，**无需做原计划工作**

## 3. Orchestrator 适配

- [x] 3.1 健康检查端点适配 PG 连通性验证（`admin.ts` 含 `/api/v1/admin/sync/health`）
- [x] 3.2 Admin 路由使用 PgDataStore + postgres.js

## 4. 测试

- [x] 4.1 创建 `test/pg-store.integration.test.ts` — PgDataStore 集成测试（131 行）
- [ ] ~~4.2-4.3 原计划 Scanner/Orchestrator mock 更新~~ — 架构已演进，无需此项

## 5. 验证

- [x] 5.1 `pnpm build` ✅
- [x] 5.2 `pnpm test`（market-interface/data）✅
- [x] 5.3 PgDataStore 已投入生产使用
