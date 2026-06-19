## 1. DbWriter 接口定义

- [x] 1.1 创建 `src/data-storage/sync-engine/src/sink/types.ts`：`DbWriter` 接口 + `DbWriterKind` 类型
- [x] 1.2 在 `src/data-storage/sync-engine/src/index.ts` 导出 `DbWriter`

## 2. PgWriter 实现

- [x] 2.1 创建 `src/data-storage/sync-engine/src/sink/pg-writer.ts`：PG 写入器骨架
- [x] 2.2 实现 `initialize()`：执行 001-init.sql + 连接就绪检查（5 次重试）
- [x] 2.3 实现 `insertCrypto()`：postgres.js 批量插入 + ON CONFLICT DO NOTHING
- [x] 2.4 实现其余 6 个 insert 方法（kline_a、adjust_factor_a、stock_info、pytdx_financial、pytdx_xdxr、pytdx_category）
- [x] 2.5 实现 `close()`：sql.end() 释放连接
- [x] 2.6 在 index.ts 导出 `PgWriter`

## 3. DuckDBWriter 适配 DbWriter 接口

- [x] 3.1 DuckDBWriter 声明 `implements DbWriter`
- [x] 3.2 确保所有现有方法签名匹配 DbWriter 接口（+5 个新 insert 方法）

## 4. SyncManager 构造函数改造

- [x] 4.1 构造函数接受 `DbWriter` 参数
- [x] 4.2 移除构造函数内部创建 DuckDBWriter 的逻辑
- [x] 4.3 更新所有调用 `this.db.*` 的地方

## 5. cli.ts 环境变量路由

- [x] 5.1 读取 `DB_KIND` + `DATABASE_URL` 环境变量
- [x] 5.2 `DB_KIND=postgresql` 时创建 PgWriter
- [x] 5.3 其他情况创建 DuckDBWriter（保持现状）
- [x] 5.4 将 writer 实例注入 SyncManager

## 6. orchestrator 适配

- [x] 6.1 更新 `src/ai-orchestrator/server/src/index.ts`：根据 DB_KIND 创建 writer
- [x] 6.2 更新 admin 路由中的 writer 类型引用（getDb 替代 getDuckDB）

## 7. 依赖与构建

- [x] 7.1 添加 `postgres` 到 `sync-engine/package.json` dependencies
- [x] 7.2 tsup.config.ts 确认 pg-writer.ts 被构建（tsup --dts 自动包含）
- [x] 7.3 `pnpm install` 更新 lockfile

## 8. 测试

- [x] 8.1 更新 `test/sync-manager.test.ts`：writer 类型改为 DbWriter
- [x] 8.2 更新 `test/sync-manager-auto.test.ts`：mock 改为 DbWriter 接口对象
- [x] 8.3 创建 `test/pg-writer.test.ts`：PgWriter 单元测试（mock postgres.js, 10 tests）
- [x] 8.4 db-writer.test.ts 无需改动（DuckDBWriter 是 DbWriter 的有效实现）

## 9. 双写验证

- [ ] 9.1 运行全量同步到 PG：`DB_KIND=postgresql pnpm sync full`（需 Docker）
- [ ] 9.2 对比 DuckDB 和 PG 的行数和数据完整性（需 Docker）
- [ ] 9.3 运行全量同步到 DuckDB：确认 DB_KIND=duckdb 仍正常（需 Docker）

## 10. 自检清单

- [x] 10.1 `pnpm build` 编译通过（sync-engine build + DTS 成功）
- [x] 10.2 `pnpm test` 所有测试通过（14 files, 137 tests, 0 failed）
- [x] 10.3 TSDoc 覆盖所有导出的类和方法（DbWriter, PgWriter, DuckDBWriter）
- [ ] 10.4 `DB_KIND=duckdb` 零退化（需 Docker + 真实同步数据）
- [ ] 10.5 `DB_KIND=postgresql` 写入成功且幂等（需 Docker）
