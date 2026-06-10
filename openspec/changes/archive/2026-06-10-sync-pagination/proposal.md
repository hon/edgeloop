## Why

当前同步管道在 syncSymbol 中只发起一次 API 请求。OKX 等数据源单次请求最多返回 300 根 K 线（默认 100），导致 `--full` 全量回填最多只能拿到 300 根蜡烛，远少于 BTC 永续合约多年的历史数据（约 2000+ 根日 K）。需要分页拉取才能拿到全部历史数据。

## What Changes

- `SyncManager.syncSymbol()` 增加分页循环：不断拉取更早的数据页，直到 API 返回空
- `OkxPlugin.fetchHistorical()` 传入 `limit: 300`，将单次请求上限从默认 100 提升到最大 300，减少请求次数
- `syncSymbol` 的状态更新逻辑调整为：跨多页汇总后，取最新蜡烛时间戳和总行数写入 session 状态

## Capabilities

### New Capabilities
- `sync-pagination`: 同步管道的分页拉取能力。`SyncManager.syncSymbol()` 在首次请求返回满页后会自动请求下一页（以当前页最早蜡烛时间为下一页上界），逐页拉取直到数据全部同步完毕。对下游 `fetchKlines` 接口透明——分页是 sync-manager 内部实现细节。

### Modified Capabilities
- `sync-symbol-filter`: 该规格中的 `--full` 需求保持不变，但行为从"拉一页"扩展为"分页拉完所有历史数据"。

## Impact

- `packages/market-data-sync/src/sync-manager.ts` — `syncSymbol()` 方法改造：单次调用 → 分页循环
- `packages/market-data-okx-plugin/src/plugin.ts` — `fetchHistorical()` 增加 `limit: 300` 参数
- `packages/market-data-sync/test/sync-manager.test.ts` — 新增分页场景测试
