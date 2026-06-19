## 1. PgDataStore 实现

- [ ] 1.1 创建 `src/market-interface/data/src/pg-store.ts`：PgDataStore 类骨架
- [ ] 1.2 实现 `query()` — crypto K 线查询（SQL 方言适配）
- [ ] 1.3 实现 `query()` — A 股 K 线查询路由
- [ ] 1.4 实现 `batch()` — 批量查询
- [ ] 1.5 实现 `getAvailableSymbols()` — 聚合交易对列表
- [ ] 1.6 实现 `getSyncStatus()` — 同步状态查询
- [ ] 1.7 添加 `postgres` 依赖到 `market-interface/data/package.json`
- [ ] 1.8 在 `market-interface/data/src/index.ts` 导出 PgDataStore

## 2. Scanner 适配

- [ ] 2.1 Scanner server 入口：创建 `createDataStore()` 工厂
- [ ] 2.2 Scanner routes：SQL 从 `$1` 参数化切换为 postgres.js 模板字符串
- [ ] 2.3 Scanner service：适配查询结果类型（PG bigint→number）
- [ ] 2.4 保持 DuckDB 路径完整（条件分支）

## 3. Orchestrator 适配

- [ ] 3.1 健康检查端点适配 PG 连通性验证
- [ ] 3.2 Admin 路由类型引用更新（getDb 替代 getDuckDB）

## 4. 测试

- [ ] 4.1 创建 `test/pg-store.test.ts` — PgDataStore 单元测试
- [ ] 4.2 更新 Scanner 测试 mock（DuckDB → PG 测试库或 mock）
- [ ] 4.3 更新 Orchestrator 测试 mock

## 5. 验证

- [ ] 5.1 Scanner 通过 PG 运行扫描，结果与 DuckDB 对比
- [ ] 5.2 Admin 页面显示 PG 连接正常
- [ ] 5.3 DB_KIND 切换读取端正常工作
- [ ] 5.4 `pnpm build` + `pnpm test` 全量通过
