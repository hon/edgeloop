# Tasks: DB 驱动的同步状态

## 1. DbWriter 接口新增 getMaxTimestamp

在 `src/data-storage/sync-engine/src/sink/types.ts` 的 `DbWriter` 接口中添加方法签名。

**完整代码**：
```ts
export interface DbWriter {
  // ... 现有方法 ...

  /**
   * 查询指定标的指定周期在 DB 中的最大时间戳。
   *
   * @param exchange - 交易所名称（crypto）或数据源名称（A 股）
   * @param symbol - 交易对或证券代码
   * @param interval - K 线周期
   * @returns 最大 timestamp_start 值（Unix ms），无数据时返回 null
   */
  getMaxTimestamp(exchange: string, symbol: string, interval: string): Promise<number | null>
}
```

**验证**: `pnpm --filter @hon/edgeloop/market-data-sync typecheck`

---

## 2. PgWriter 实现 getMaxTimestamp

在 `src/data-storage/sync-engine/src/sink/pg-writer.ts` 中实现方法。

**上下文**: PgWriter 已有 `sql` 属性（postgres.js 连接池），已有 `insertCrypto`/`insertAStock` 方法。

**完整代码**（在 `close()` 之前添加）：
```ts
/**
 * 查询指定标的指定周期的最大时间戳。
 *
 * Crypto 数据查 kline_crypto，A 股查 kline_a。
 *
 * @param exchange - 交易所/数据源名称
 * @param symbol - 交易对/证券代码
 * @param interval - K 线周期
 * @returns 最大 timestamp_start，无数据返回 null
 */
async getMaxTimestamp(exchange: string, symbol: string, interval: string): Promise<number | null> {
  // 判断是 crypto 还是 A 股：通过 exchange 是否在已知 A 股源中
  const aStockSources = ['TICKFLOW', 'PYTDX']
  if (aStockSources.includes(exchange)) {
    const rows = await this.sql<{ max_ts: number | null }[]>`
      SELECT MAX(timestamp_start) AS max_ts
      FROM kline_a
      WHERE instrument_id = ${symbol}
        AND interval = ${interval}
        AND data_source = ${exchange}
    `
    return rows[0]?.max_ts ?? null
  }
  const rows = await this.sql<{ max_ts: number | null }[]>`
    SELECT MAX(timestamp_start) AS max_ts
    FROM kline_crypto
    WHERE exchange = ${exchange}
      AND symbol = ${symbol}
      AND interval = ${interval}
  `
  return rows[0]?.max_ts ?? null
}
```

**验证**: `pnpm --filter @hon/edgeloop/market-data-sync build`

---

## 3. SyncManager.syncSymbol 改用 DB 查询

在 `src/data-storage/sync-engine/src/sync-manager.ts` 的 `syncSymbol` 方法中，将 `state.getLastTimestamp` 替换为 `db.getMaxTimestamp`。

**上下文**: `syncSymbol` 方法第 487 行附近。`state` 是 `SyncStateManager` 实例，`db` 是 `DbWriter` 实例。

**完整变更**：

将：
```ts
const lastTs = this.state.getLastTimestamp(exchange, symbol, interval)
```

改为：
```ts
// full 模式忽略 DB 已有数据，从 0 开始全量拉取
const lastTs = full ? 0 : (await this.db.getMaxTimestamp(exchange, symbol, interval) ?? 0)
```

`resetSession` 块保留不动（它与 `lastTs` 是不同职责——清理 state 嵌套结构用于断点续传），`full=true` 时 `lastTs=0` 已保证全量拉取。

**验证**: `pnpm --filter @hon/edgeloop/market-data-sync build && pnpm --filter @hon/edgeloop/market-data-sync test`

---

## 自检清单

- [ ] PgWriter 编译通过
- [ ] SyncManager 编译通过
- [ ] `getMaxTimestamp` 对空表返回 null
- [ ] `getMaxTimestamp` 对有数据的表返回正确的 `MAX(timestamp_start)`
- [ ] 全量同步 `full=true` 时仍无视 DB 已有数据
- [ ] 增量同步从 DB 查询 `lastTs` 而非 state 文件
- [ ] 新标的（DB 无数据）自动从 epoch 开始拉取
