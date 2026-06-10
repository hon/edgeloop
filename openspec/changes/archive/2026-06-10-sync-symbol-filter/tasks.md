## 1. SyncManager — 添加 symbol 过滤和 full 回填参数

**Files:**
- Modify: `packages/market-data-sync/src/sync-manager.ts`
- Modify: `packages/market-data-sync/test/sync-manager.test.ts`

- [ ] 1.1 修改 `SyncManager.run()` 方法签名，增加 `symbols?: string[]` 和 `full?: boolean` 参数

```typescript
  /**
   * 执行同步。
   *
   * @param exchange - 可选，指定只同步某个数据源
   * @param interval - 可选，指定只同步某个周期
   * @param symbols - 可选，指定只同步某些标的（空数组或不传 = 全部）
   * @param full - 可选，true 时忽略增量状态，全量回填
   * @returns 各数据源的同步报告
   */
  async run(
    exchange?: string,
    interval?: string,
    symbols?: string[],
    full?: boolean,
  ): Promise<SyncReport[]> {
    const reports: SyncReport[] = []
    const entries = Object.entries(this.config.exchanges)
      .filter(([key]) => !exchange || key === exchange)
      .filter(([, val]) => val.enabled)

    for (const [exName, exCfg] of entries) {
      const report = await this.syncExchange(exName, exCfg, interval, symbols, full)
      reports.push(report)
    }
    return reports
  }
```

- [ ] 1.2 修改 `syncExchange()` 签名和标的过滤逻辑

`syncExchange()` 方法签名改为：

```typescript
  private async syncExchange(
    exName: string,
    exCfg: ExchangeConfig,
    intervalFilter?: string,
    symbolsFilter?: string[],
    full?: boolean,
  ): Promise<SyncReport> {
```

在 `fetchSymbols()` 之后、遍历之前插入标的过滤：

```typescript
      let symbols = await source.fetchSymbols()
      // 如果传了 symbolsFilter，取交集
      if (symbolsFilter && symbolsFilter.length > 0) {
        symbols = symbols.filter(s => symbolsFilter.includes(s))
      }
      report.symbolCount = symbols.length
```

- [ ] 1.3 修改 `syncSymbol()` 支持 full 模式

方法签名增加 `full?: boolean` 参数，并在开头增加重置逻辑：

```typescript
  private async syncSymbol(
    source: SyncSource,
    exchange: string,
    symbol: string,
    interval: string,
    report: SyncReport,
    full?: boolean,
  ): Promise<void> {
    try {
      // full 模式下重置已同步状态
      if (full) {
        this.state.resetSession(exchange, symbol, interval)
      }
      const lastTs = this.state.getLastTimestamp(exchange, symbol, interval)
      const from = lastTs > 0 ? lastTs + 1 : 0
      const to = Date.now()

      if (from >= to) return

      const rawRows = await source.fetchKlines(symbol, interval, from, to)
      if (rawRows.length === 0) return

      if (source.kind === 'a-stock') {
        const aRows: AKlineRow[] = (rawRows as ARawRow[]).map(r => ({
          // ... 现有映射逻辑不变
        }))
        await this.db.insertAStock(aRows)
      } else {
        const cRows: CryptoKlineRow[] = (rawRows as CryptoRawRow[]).map(r => ({
          // ... 现有映射逻辑不变
        }))
        await this.db.insertCrypto(cRows)
      }

      const lastRowTs = Math.max(...rawRows.map(r => r.timestampStart))
      this.state.updateSession(exchange, symbol, interval, lastRowTs, rawRows.length)
      report.totalRowsInserted += rawRows.length
    } catch (err) {
      report.errors.push({ symbol, interval, error: String(err) })
    }
  }
```

并修改 `syncExchange()` 中对 `syncSymbol` 的调用以传递 `full`：

```typescript
      for (let i = 0; i < symbols.length; i += maxConcurrent) {
        const batch = symbols.slice(i, i + maxConcurrent)
        await Promise.all(
          batch.map(async symbol => {
            for (const inv of intervals) {
              await this.syncSymbol(source, exName, symbol, inv, report, full)
            }
          }),
        )
      }
```

- [ ] 1.4 添加 symbol 过滤测试（追加到 `sync-manager.test.ts`）

```typescript
it('symbols 过滤只同步指定标的', async () => {
  SyncManager.registerSource('MOCK', () => mockSource)
  const manager = new SyncManager(config, state, writer)
  const reports = await manager.run(undefined, undefined, ['SYM1'])
  expect(reports).toHaveLength(1)
  const calls = vi.mocked(mockSource.fetchKlines).mock.calls
  const calledSymbols = [...new Set(calls.map(c => c[0]))]
  expect(calledSymbols).toEqual(['SYM1'])
  expect(calledSymbols).not.toContain('SYM2')
})

it('symbols 为空不过滤（同步全部）', async () => {
  SyncManager.registerSource('MOCK', () => mockSource)
  const manager = new SyncManager(config, state, writer)
  const reports = await manager.run()
  const calls = vi.mocked(mockSource.fetchKlines).mock.calls
  const calledSymbols = [...new Set(calls.map(c => c[0]))]
  expect(calledSymbols).toContain('SYM1')
  expect(calledSymbols).toContain('SYM2')
})

it('full=true 时忽略已同步状态', async () => {
  SyncManager.registerSource('MOCK', () => mockSource)
  const manager = new SyncManager(config, state, writer)
  await manager.run()
  expect(mockSource.fetchKlines).toHaveBeenCalled()

  state.updateSession('MOCK', 'SYM1', '1h', 2000, 2)
  vi.mocked(mockSource.fetchKlines).mockClear()

  await manager.run(undefined, undefined, undefined, true)

  const callFrom = vi.mocked(mockSource.fetchKlines).mock.calls[0][2]
  expect(callFrom).toBe(0)
})
```

- [ ] 1.5 运行全部测试确保通过

Run: `pnpm --filter @hon/trading-agents/market-data-sync test`
Expected: All tests PASS (包括新增的 3 个测试)

- [ ] 1.6 Commit

```bash
git add packages/market-data-sync/src/sync-manager.ts packages/market-data-sync/test/sync-manager.test.ts
git commit -m "feat(sync): add symbol filter and full backfill options"
```

## 2. CLI — 添加 --symbol 和 --full 参数

**Files:**
- Modify: `packages/market-data-sync/src/cli.ts`

- [ ] 2.1 扩展 CliArgs 接口

```typescript
interface CliArgs {
  command: 'sync' | 'status'
  exchange?: string
  interval?: string
  symbols?: string[]
  full?: boolean
}
```

- [ ] 2.2 添加参数解析逻辑

```typescript
function parseArgs(): CliArgs {
  const args: CliArgs = { command: 'sync' }
  for (let i = 2; i < process.argv.length; i++) {
    switch (process.argv[i]) {
      case '--status':
        args.command = 'status'
        break
      case '--exchange':
        args.exchange = process.argv[++i]
        break
      case '--interval':
        args.interval = process.argv[++i]
        break
      case '--symbol':
        if (!args.symbols) args.symbols = []
        args.symbols.push(process.argv[++i])
        break
      case '--full':
        args.full = true
        break
    }
  }
  return args
}
```

- [ ] 2.3 将 symbols 和 full 传递给 SyncManager.run()

```typescript
const reports = await manager.run(args.exchange, args.interval, args.symbols, args.full)
```

- [ ] 2.4 运行测试确保 CLI 改动不影响核心逻辑

Run: `pnpm --filter @hon/trading-agents/market-data-sync test`
Expected: All tests PASS

- [ ] 2.5 Commit

```bash
git add packages/market-data-sync/src/cli.ts
git commit -m "feat(sync): add --symbol and --full CLI flags"
```
