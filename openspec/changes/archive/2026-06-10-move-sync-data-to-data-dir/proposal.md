## Why

当前 `sync-data/` 目录位于项目根目录，存放市场数据同步的配置、DuckDB 数据库和同步状态文件。这些文件仅由 `packages/market-data-sync/`（产出）和 `packages/market-data-local/` + `apps/scanner/`（消费）使用。根目录应仅放置跨项目共用的顶层配置文件，将包级别的运行时数据目录放在根目录不符合 Monorepo 的目录组织原则。若未来其他包也产生类似数据目录，根目录将变得越来越混乱。

## What Changes

1. **目录重命名**：`sync-data/` → `data/market-data-sync/`
2. **源文件路径更新**：`cli.ts`、`local-plugin.ts`、`db.ts`、`scanner/index.ts` 中的硬编码路径
3. **`.gitignore` 更新**：`sync-data/` 条目 → `data/market-data-sync/`
4. **文档路径更新**：design doc 和 plan 中的路径引用

## Capabilities

### New Capabilities

- `project-data-layout`: 定义项目根目录 `data/` 作为运行时数据的统一存放位置，各包以 `<data>/<package-name>/` 命名子目录

### Modified Capabilities

<!-- 无 spec 层面的行为变更——仅目录重命名，不涉及接口或功能的修改 -->

## Impact

- `packages/market-data-sync/src/cli.ts` — `SYNC_DATA_DIR` 常量路径
- `packages/market-data-local/src/local-plugin.ts` — 默认 `dbPath` 参数值
- `packages/market-data-local/src/db.ts` — JSDoc
- `apps/scanner/server/index.ts` — `LOCAL_DB_PATH` 回退值
- `.gitignore` — 忽略条目
- `docs/superpowers/plans/2026-06-09-local-market-data-sync.md` — 文档
- `docs/superpowers/specs/2026-06-09-local-market-data-sync-design.md` — 文档
- `openspec/specs/local-market-data-sync.md` — symlink（不受影响，指向不变）
