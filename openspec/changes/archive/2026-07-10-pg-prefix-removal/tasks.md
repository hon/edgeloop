## 1. Rust — pg 模块重命名

- [ ] 1.1 `git mv src/trading-engine/core/src/pg/ src/trading-engine/core/src/store/`
- [ ] 1.2 更新 `lib.rs`: `pub mod pg;` → `pub mod store;`
- [ ] 1.3 `store/orders.rs`: `PgOrderStore` → `OrderStore`
- [ ] 1.4 `store/mod.rs`: 更新 pub use 引用
- [ ] 1.5 `engine/mod.rs`: 更新 use 引用 `crate::pg::` → `crate::store::`
- [ ] 1.6 `bin/server.rs`: 更新 use 引用
- [ ] 1.7 `tests/pg_store.rs`: 更新引用，文件重命名为 `tests/store.rs`
- [ ] 1.8 `cargo check -p trading-engine-core` 编译通过
- [ ] 1.9 `cargo test -p trading-engine-core` 全量通过

## 2. TS — PgWriter 重命名

- [ ] 2.1 `sink/pg-writer.ts`: `PgWriter` → `Writer`，文件名 → `writer.ts`
- [ ] 2.2 `sink/index.ts` / `src/index.ts`: 更新 export
- [ ] 2.3 `cli.ts`: 更新 import/注释
- [ ] 2.4 `test/pg-writer.test.ts` → `test/writer.test.ts`，更新类名
- [ ] 2.5 `test/pg-writer.integration.test.ts` → 更新类名
- [ ] 2.6 Orchestrator `db.ts`: `isPgWriter()` → `isDbWriter()`, `getPgSql()` → `getDbSql()`
- [ ] 2.7 Orchestrator `index.ts`, `routes/*`: 更新引用
- [ ] 2.8 `pnpm --filter @hon/edgeloop/market-data-sync build` 通过

## 3. TS — PgDataStore 重命名

- [ ] 3.1 `data/src/pg-store.ts`: `PgDataStore` → `DataStore`，文件名 → `data-store.ts`
- [ ] 3.2 `data/src/index.ts`: 更新 export
- [ ] 3.3 `data/src/types.ts`: 更新注释
- [ ] 3.4 `test/pg-store.integration.test.ts`: 更新类名
- [ ] 3.5 Strategy-runner: 更新所有 `PgDataStore` import
- [ ] 3.6 Scanner: 更新引用
- [ ] 3.7 `pnpm --filter @hon/edgeloop/market-data build` 通过
- [ ] 3.8 `pnpm -r test` 全量通过

## 4. 审查与归档

- [ ] 4.1 最终 `cargo test` + `pnpm test` 全量回归
- [ ] 4.2 合并 + 归档
