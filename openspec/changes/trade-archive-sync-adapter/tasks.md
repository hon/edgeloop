## 1. 依赖与脚手架

- [x] 1.1 在 `src/data-storage/sync-engine/package.json` 增加 `@grpc/grpc-js` 与 `@grpc/proto-loader` 依赖声明（复用 pnpm store 中已存在的版本）
- [x] 1.2 创建 `src/data-storage/sync-engine/src/archive/` 目录与 `types.ts`（内部类型：`ParsedInstrument`、proto 镜像类型）

## 2. 自有 gRPC 客户端

- [x] 2.1 实现 `archive/engine-client.ts`：`TradingEngineArchiveClient`，参考 `live-trading/server/engine-client.ts` 的 `loadProto` / `withTimeout` / `fromSnake` 模式（不注入 trace interceptor，见 design D1 ponytail 简化），proto 路径相对 `trading-engine/core/proto/trading-engine.proto`
- [x] 2.2 封装 `getFills(params)` 与 `getOrdersHistory(params)`，返回 camelCase 的 `FillInfo[]` / `OrderHistoryInfo[]`
- [x] 2.3 导出 `close()` 关闭 gRPC 连接

## 3. ArchiveService 管线原语

- [x] 3.1 实现 `parseInstrument(instId)`：后缀推断 `instrumentType`（SWAP→perpetual、FUTURES→future、OPT→option、无后缀现货默认 spot），固定 `exchange='OKX'` / `marketType='crypto'`，剥离后缀得 `symbol`
- [x] 3.2 实现 `resolveInstrumentId(instId)`：先查 `instruments`（`WHERE exchange=? AND symbol=?`），未命中则最小 upsert（`ON CONFLICT (exchange, symbol) DO NOTHING RETURNING id`，metadata 保留原始 instId），仍空则回查，保证返回非空 UUID
- [x] 3.3 `ArchiveService` 构造时注入 `Writer`，经 `writer.getSql()` 执行查询/upsert，复用现有 PG 连接

## 4. 导出与接线

- [x] 4.1 在 `src/data-storage/sync-engine/src/index.ts` 导出 `ArchiveService` 与 `TradingEngineArchiveClient`
- [x] 4.2 为 `parseInstrument` 与 `resolveInstrumentId` 编写单元测试（mock postgres.js，覆盖查命中/upsert/并发竞态三条路径）
