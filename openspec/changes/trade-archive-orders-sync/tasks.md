## 2C：orders 同步

### 2C.1 — 实现 `syncOrders` 拉取 + 映射
- **文件**: `src/data-storage/sync-engine/src/archive/archive-service.ts`
- **内容**:
  - 新增常量 `ORDERS_LOOKBACK_MS`（默认 30 天）、`ORDERS_COLUMNS_PER_ROW`（18）、`ORDERS_COLUMNS`（与 `003-add-trade-archive.sql` 表结构顺序一致的列名数组）。
  - 新增私有 helper `parseLever(lever: string): number | null`（`parseInt` + 兜底 `null`）。
  - 新增 `async syncOrders(client, now = Date.now()): Promise<number>`：
    - `begin = now - ORDERS_LOOKBACK_MS`，调用 `client.getOrdersHistory({ exchange: EXCHANGE, begin, limit: 100 })`。
    - 空响应直接返回 0。
    - 逐条 `resolveInstrumentId(o.instId)` 解析外键，映射为 `trade_orders` 行（`c_time` / `u_time` → `Date`，`lever` → `parseLever`，`raw_json` 存原始对象）。
    - 分批写入（batch 计算同 `syncFills`），返回实际写入行数（累加 `result.count`）。

### 2C.2 — 幂等 upsert（`DO UPDATE`）
- **文件**: 同上（合并在 2C.1 的写入语句内）
- **内容**: 写入 SQL 使用
  `ON CONFLICT (instrument_id, order_id) DO UPDATE SET <可变列> = EXCLUDED.<列>, synced_at = NOW()`，
  更新列含 `side, pos_side, order_type, sz, px, fill_sz, avg_px, state, category, c_time, u_time, pnl, fill_fee, fill_fee_ccy, lever, raw_json`（排除主键维度）。

### 2C.3 — 测试
- **文件**: `src/data-storage/sync-engine/test/archive-service.test.ts`
- **内容**（新增 `describe('ArchiveService.syncOrders')`）：
  1. 正常同步：拉取 → 解析标的 → 写入 `trade_orders`，返回写入行数，验证 `instruments` 自动 upsert。
  2. 幂等更新：同批同步两次，第二次 `state` 从 `live` 变 `filled`，验证仅 1 行且 `state` 被更新；返回写入数（首次 N，二次 0 或按 count 语义）。
  3. 字段映射：`c_time` / `u_time` 为 `Date`、`lever` 字符串转 `INTEGER`、`raw_json` 含原 `OrderHistoryInfo`、`Decimal` 字段字符串透传。
  4. 不同标的同名 `order_id` 不冲突，各写 1 行。
  5. 空响应返回 0，不写库。

### 文档同步（pre-merge）
- `src/data-storage/sync-engine/src/archive/README.md`：补充 `syncOrders` 到 API 概览 + `OrderHistoryInfo` 类型说明。
- 根 `README.md`：在 archive 子模块导出表补充 `syncOrders` 一行。
