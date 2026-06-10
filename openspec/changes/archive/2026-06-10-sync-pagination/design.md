## Context

目前的 `SyncManager.syncSymbol()` 对每个 `(symbol, interval)` 仅调用一次 `source.fetchKlines(symbol, interval, from, to)`。OKX API 单次最多返回 300 根 K 线，默认 100 根。对于 BTC-USDT-SWAP 1D 等品种（历史数据约 2000+ 根），一次请求远远不够，需要分页拉取。

相关代码：
- `packages/market-data-sync/src/sync-manager.ts` — `syncSymbol()` 是改造点
- `packages/market-data-okx-plugin/src/plugin.ts` — `fetchHistorical()` 中调用 `getCandles` 时可以传 `limit: 300`

## Goals / Non-Goals

**Goals:**
- `syncSymbol()` 能自动分页拉取全部历史数据，直到 API 返回空
- `--full` 模式下完整回填所有历史 K 线（不再止于前 300 根）
- 增量同步行为不变（`from = lastTimestamp + 1` 通常只有少量新数据，不需分页）
- OKX 插件单次请求提升到最大 300 根，减少总请求次数

**Non-Goals:**
- 不在 `fetchKlines` / `fetchHistorical` 接口层面加分页——保持接口语义不变（"拉取指定时间范围的 K 线"）
- 不引入可配置的分页大小参数——OKX 最大上限 300 是固定值，直接使用
- 不变更 DB 写入逻辑或状态管理模型

## Decisions

### 1. 分页位置：SyncManager 层（syncSymbol），而非 Source 或 Plugin 层

| 方案 | 优点 | 缺点 |
|------|------|------|
| **在 syncSymbol 循环** | 数据源无关，TickFlow 等后续来源自动受益；保持 fetchKlines 语义不变 | 需要额外管理循环边界 |
| 在 OkxSource.fetchKlines 内部 | 对 SyncManager 透明 | 其他来源需要各自实现，重复逻辑 |
| 在 OkxPlugin.fetchHistorical 内部 | 最底层 | 改变插件契约，本地 LocalPlugin 不需要分页 |

**决策**：syncSymbol 做分页循环。分页是同步管道的需求，放在此处语义最清晰。

### 2. 分页方向：固定 `from`，逐页拉低 `to`

由于 OKX API 按时间倒序返回（最新在前），当前页拿到的是时间区间 `[oldestTs, newestTs]` 内的数据。为获取更早的数据，将下一页的 `to` 设为当前页的 `oldestTs`。

```
Page 1: fetchKlines(sym, intv, from=0,     to=now)     → 数据在 [T₃₀₀, T₁] 区间
Page 2: fetchKlines(sym, intv, from=0,     to=T₃₀₀)    → 数据在 [T₆₀₀, T₃₀₁] 区间
Page 3: fetchKlines(sym, intv, from=0,     to=T₆₀₀)    → 数据在 [T₉₀₀, T₆₀₁] 区间
...
```

OKX API 参数映射：
```
after: query.to     → 返回早于 to 的数据 (timestamp < to)
before: query.from  → 返回晚于 from 的数据 (timestamp >= from)
```

因此 `after: to, before: from` 实现 `[from, to)` 区间查询。将 `to` 往前移即可请求更早的分页。

### 3. 退出条件：fetchKlines 返回空行

当所有历史数据拉取完毕后，`fetchKlines` 返回空数组，循环退出。不需要依赖 page size 判断。

### 4. OKX 插件 batch size: limit=300

OKX API 的 `limit` 参数默认 100，最大 300。在 `OkxPlugin.fetchHistorical` 中传入 `limit: 300`，将每页数据量最大化，减少分页轮次。

```typescript
const rawRows = await this.client.getCandles({
    instId,
    bar: intervalToOkxBar(query.interval),
    after: query.to,
    before: query.from,
    limit: 300,  // 新增
})
```

### 5. 状态更新：跨页汇总

原逻辑在单次请求后直接用 `Math.max(timestamps)` 和 `rows.length` 更新 session。改为：

```typescript
let totalFetched = 0
let latestTs = 0

while (currentFrom < currentTo) {
    const rows = await source.fetchKlines(...)
    if (rows.length === 0) break
    
    // 写入 DB（保持不变）
    
    const oldestInBatch = Math.min(...rows.map(r => r.timestampStart))
    const newestInBatch = Math.max(...rows.map(r => r.timestampStart))
    
    totalFetched += rows.length
    latestTs = Math.max(latestTs, newestInBatch)
    currentTo = oldestInBatch  // 下一页上界
}

if (totalFetched > 0) {
    this.state.updateSession(exchange, symbol, interval, latestTs, totalFetched)
    report.totalRowsInserted += totalFetched
}
```

### 6. 增量同步不受影响

增量同步时 `from = lastTimestamp + 1`，最多只有 1 根新 K 线或少数补漏数据，循环会立即退出。

## Risks / Trade-offs

| 风险 | 缓解措施 |
|------|---------|
| 分页循环中如果 `oldestInBatch === currentTo`，即最新蜡烛时间戳 == 旧的分页上界，导致死循环 | `currentTo = oldestInBatch` 将上界设为最早蜡烛的时间戳，`after: oldestInBatch` 返回 `timestamp < oldestInBatch`，确保不会重复拉取到相同数据；如果 `oldestInBatch === currentTo` 说明没有新数据，下一个请求返回空，循环自然退出 |
| 长历史数据（例如 BTC 永续合约 1m）可能需数百次请求 | 每次请求 300 根，1m 合约约 4 年数据 ≈ 700 次请求。在 2.5 秒/100 根的速率下，约需 ~7 分钟。这是 OKX API 限制，无法跳过的物理步骤 |
| 分页循环中若中间某页出错（网络超时），全部数据丢失 | 改为每次写入 DB 独立提交，出错页不影响已写入数据；但同步状态只更新最后汇总的值 |
