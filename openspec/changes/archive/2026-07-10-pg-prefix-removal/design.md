## Decisions

纯机械重命名，无功能变更。每步严格遵循：rename → compile → test → next。

### 变更映射表

| 原名 | 新名 | 位置 |
|------|------|------|
| `PgOrderStore` | `OrderStore` | Rust: `store/orders.rs` |
| `pg` module | `store` module | Rust: `src/trading-engine/core/src/pg/` → `store/` |
| `PgWriter` | `Writer` | TS: `sync-engine/src/sink/pg-writer.ts` |
| `PgDataStore` | `DataStore` | TS: `market-interface/data/src/pg-store.ts` |
| `isPgWriter()` | `isDbWriter()` | TS: `orchestrator/db.ts` |
| `getPgSql()` | `getDbSql()` | TS: `orchestrator/db.ts` |
| `pg-writer.ts` | `writer.ts` | TS: sync-engine 文件名 |
| `pg-store.ts` | `data-store.ts` | TS: market-interface 文件名 |

### 执行顺序

1. Rust: 目录 mv + 类重命名 → `cargo check` → `cargo test`
2. TS: 类重命名 + 文件名重命名 → `pnpm build` → `pnpm test`
3. 收尾: 检查遗留引用
