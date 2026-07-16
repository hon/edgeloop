## Context

Phase 0/1/2A 已完成：`trade_fills` 表就绪（迁移 `003-add-trade-archive.sql`），`ArchiveService` 已有 `resolveInstrumentId()`（查/upsert `instruments` 保证 FK 不悬空），`TradingEngineArchiveClient.getFills()` 已能拉取最近成交并 `fromSnake` 为 `FillInfo[]`。当前缺口：尚无方法将 `FillInfo` 映射为 `trade_fills` 行并写入 PG。

约束：
- `data-storage` 为下层，**不 import** `services/live-trading`（arch-guardian 会拦截）。
- 复用 `Writer.getSql()` 暴露的 postgres.js 实例，不新建连接池。
- 2 天过期窗口：OKX 成交明细有留存上限，fills 同步须先于 orders 落地（实现计划依赖路线图已明确）。

## Goals / Non-Goals

**Goals:**
- 实现 `ArchiveService.syncFills()`：拉取最近 2 天成交 → 解析标的 → 映射 → 幂等写入 `trade_fills`。
- 以 `ON CONFLICT (instrument_id, trade_id) DO NOTHING` 保证幂等。
- 新增测试验证幂等性。

**Non-Goals:**
- `syncOrders`（2C）、定时触发（2D）、前端切数据源（Phase 3）不在本变更范围。
- 不新增 gRPC 客户端、不新建 broker trait（2A 已覆盖）。
- 不做 OKX 频率限制保护（2D.4，后续变更）。

## Decisions

**D1：映射字段对齐 proto `FillInfo`**
`FillInfo` 字段（`instId/orderId/tradeId/side/fillPx/fillQty/fillTime/fee/feeCcy/pnl/posSide`）经 `fromSnake` 已是 camelCase，与 `trade_fills` 列一一对应：
- `fillTime`（Unix ms）→ `toISOString()` 转 `TIMESTAMPTZ`；
- 所有 Decimal 字段（`fillPx/fillQty/fee/pnl`）作为字符串直传至 `DECIMAL` 列（postgres.js 接受字符串构造 decimal）；
- `raw_json` 存完整 `FillInfo` 原始对象（便于后续跨平台字段扩展）。
- 替代方案：在 `archive/types.ts` 引入额外 DTO。否决——`FillInfo` 已镜像 proto，直接映射最小且对齐契约。

**D2：幂等用 `DO NOTHING` 而非 `DO UPDATE`**
fills 属 immutable 成交记录，重复同步不应覆盖（价格/数量不会变）。`UNIQUE(instrument_id, trade_id)` 冲突时 `DO NOTHING` 最简单且语义正确。
- 对比 `trade_orders` 用 `DO UPDATE`（状态会变，2C 范畴）——fills 不走该路径。

**D3：批量写入 + 参数上限分批**
沿用 `Writer` 的 `chunkRows` 思路（lesson-026：postgres.js 多行 insert 超 65534 参数上限）。`trade_fills` 每行 12 列，2 天成交通常 < 数千条，单次 `sql(values, ...cols)` 即可；但为安全仍按列数分批。

**D4：时间窗口由调用方传入 begin/end**
`getFills()` 已支持 `begin/end`（Unix ms）。`syncFills()` 默认 `begin = now - 2天`，封装在方法内，调用方无需关心窗口计算。

**D5：依赖注入 `TradingEngineArchiveClient`**
`syncFills()` 接收 `client: TradingEngineArchiveClient` 参数（而非内部 new），便于测试用 mock 替换 gRPC 调用（2B.3 测试需要）。`resolveInstrumentId` 已通过构造注入的 `writer` 持有 PG 连接。

## Risks / Trade-offs

- [Risk] 大批量成交触发 PG 参数上限 → 沿用分批写入（D3）。
- [Risk] `instruments` 表未预置 → `resolveInstrumentId` 已 upsert 兜底，FK 不悬空（2A 已验证）。
- [Risk] `fillTime` 为 0 或非法导致 TIMESTAMPTZ 异常 → 调用方保证 OKX 返回合法 ms；测试覆盖正常值。
- [Risk] gRPC 不可达 → `getFills` 超时抛错向上传播，由 2D 调度层处理重试（本变更不处理）。

## Migration Plan

无 DB 迁移（表已存在）。仅新增 TS 代码 + 测试。合并后即可被 2D 调度或 Phase 3 前端触发调用。回滚：git revert。

## Open Questions

<!-- 无。2C/2D 各自独立变更处理。 -->
