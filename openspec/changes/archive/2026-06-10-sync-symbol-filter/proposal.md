## Why

当前 `market-data-sync` 的 CLI 和 SyncManager 只支持按数据源（`--exchange`）和周期（`--interval`）过滤，无法指定仅同步少量感兴趣的标的。对于有数百个交易对的数据源（如 OKX），同步全部标的耗时较长，用户希望先同步几个核心标的做验证。同时，增量同步逻辑已存在但缺少显式的 `--full` 标记，用户无法在需要时强制重拉。

## What Changes

1. **CLI 新增 `--symbol` 参数** — 可重复指定或单次传入，仅同步匹配的标的
2. **CLI 新增 `--full` 参数** — 强制忽略已同步状态，全量回填
3. **SyncManager API 扩展** — `run()` 方法新增 `symbols?: string[]` 和 `full?: boolean` 参数
4. **增量同步行为确认** — 不传 `--full` 时保持现有增量行为不变

## Capabilities

### New Capabilities
- `sync-symbol-filter`: 支持在 CLI 和 SyncManager 中按标的名称白名单过滤同步范围，以及通过全量回填标记控制增量/全量模式

### Modified Capabilities

无 — 当前没有对应 `market-data-sync` 包的 spec，本次变更是新增过滤能力，不修改已有 spec 定义的行为

## Impact

- `packages/market-data-sync/src/cli.ts` — `parseArgs()` 增加 `--symbol` 和 `--full` 解析
- `packages/market-data-sync/src/sync-manager.ts` — `run()`、`syncExchange()`、`syncSymbol()` 增加 symbols 和 full 参数
- `packages/market-data-sync/test/sync-manager.test.ts` — 新增 symbol 过滤和 full 模式的测试
