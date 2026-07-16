## 1. 实现 syncFills

- [x] 1.1 在 `ArchiveService` 新增 `syncFills(client: TradingEngineArchiveClient)`：默认 `begin = Date.now() - 2天`，调用 `client.getFills()` 拉取成交
- [x] 1.2 逐条 `resolveInstrumentId(fill.instId)` 解析外键，将 `FillInfo` 映射为 `trade_fills` 行（`fillTime`→TIMESTAMPTZ、`raw_json` 存原对象）
- [x] 1.3 按列数分批，使用 `INSERT INTO trade_fills ... ON CONFLICT (instrument_id, trade_id) DO NOTHING` 幂等写入
- [x] 1.4 补充 TSDoc（方法职责、参数、返回写入行数、异常说明）

## 2. 测试

- [x] 2.1 新增 `archive-service.test.ts`：mock `TradingEngineArchiveClient.getFills` + 内存/in-memory PG（或 mock `writer.getSql`），验证正常写入与 `instruments` 自动 upsert
- [x] 2.2 验证幂等性：同一 `trade_id` 同步两次只落 1 行；不同标的同名 `trade_id` 各写 1 行
- [x] 2.3 验证字段映射：`fill_time` 为正确 TIMESTAMPTZ、`raw_json` 含原 `FillInfo`
