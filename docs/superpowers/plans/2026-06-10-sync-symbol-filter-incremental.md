# 同步功能增强 — 指定标的 + 增量同步

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 为市场数据同步 CLI 和 SyncManager 添加 `--symbol` 参数支持，允许用户只同步指定的标的；增量同步已实现，新增 `--full` 强制全量回填选项。

**Architecture:** 仅在 `market-data-sync` 包内修改：CLI 参数解析加 `--symbol`，SyncManager 加 `symbols?` 白名单过滤、`full?: boolean` 控制跳过增量逻辑。

**Tech Stack:** TypeScript, Vitest

---

## 文件结构

```
packages/market-data-sync/
  src/
    cli.ts                  # 修改：解析 --symbol 和 --full
    sync-manager.ts         # 修改：run() 加 symbols? 和 full? 参数
  test/
    sync-manager.test.ts    # 修改：新增 symbol 过滤和 --full 测试
```

无新增文件，全是修改。

---

### Task 1: SyncManager — 添加 symbol 过滤和 full 回填参数

**Files:**
- Modify: `packages/market-data-sync/src/sync-manager.ts`
- Modify: `packages/market-data-sync/test/sync-manager.test.ts`

**分析：** 当前 `SyncManager.run()` 只支持 `exchange?` 和 `interval?` 两个过滤参数。`syncExchange()` 内调用 `source.fetchSymbols()` 获取全部标的，然后全量遍历。需要添加：

1. `run(exchange?, interval?, symbols?, full?)` — 第 3 个参数传入标的白名单
2. `syncExchange()` 内 `fetchSymbols()` 后与白名单取交集
3. `full=true` 时重置 session 的 lastTimestamp，使其从 0 开始拉取

- [ ] **Step 1: 修改 SyncManager.run() 方法签名**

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

- [ ] **Step 2: 修改 syncExchange() 传入 symbols 白名单**

```typescript
  private async syncExchange(
    exName: string,
    exCfg: ExchangeConfig,
    intervalFilter?: string,
    symbolsFilter?: string[],
    full?: boolean,
  ): Promise<SyncReport> {
```

- [ ] **Step 3: 在 syncExchange() 中添加标的过滤逻辑**

在 `fetchSymbols()` 之后、遍历之前插入过滤：

```typescript
      let symbols = await source.fetchSymbols()
      // 如果传了 symbolsFilter，取交集
      if (symbolsFilter && symbolsFilter.length > 0) {
        symbols = symbols.filter(s => symbolsFilter.includes(s))
      }
      report.symbolCount = symbols.length
```

- [ ] **Step 4: 修改 syncSymbol() 支持 full 模式**

当 `full=true` 时，先重置 session 的 lastTimestamp 再拉取：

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
      // ... 其余不变
```

需要在 `syncExchange()` 中调用 `syncSymbol()` 时传入 `full`：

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

- [ ] **Step 5: 添加现有测试用例的 `full` 参数（保持向后兼容）**

现有测试用例调用 `manager.run()` 时不传 `full`（undefined），行为不变：
```typescript
// 现有测试 - 不传 symbols/full，走原有行为
const reports = await manager.run()
// 等价于：
const reports = await manager.run(undefined, undefined, undefined, undefined)
```

无需修改现有测试的调用。

- [ ] **Step 6: 编写 symbol 过滤测试（追加到 sync-manager.test.ts）**

```typescript
it('symbols 过滤只同步指定标的', async () => {
  SyncManager.registerSource('MOCK', () => mockSource)
  const manager = new SyncManager(config, state, writer)
  const reports = await manager.run(undefined, undefined, ['SYM1'])
  expect(reports).toHaveLength(1)
  // fetchKlines 应只被 SYM1 调用，而非 SYM2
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
  // 先同步一次
  SyncManager.registerSource('MOCK', () => mockSource)
  const manager = new SyncManager(config, state, writer)
  await manager.run()
  expect(mockSource.fetchKlines).toHaveBeenCalled()

  // 设置已同步状态
  state.updateSession('MOCK', 'SYM1', '1h', 2000, 2)
  vi.mocked(mockSource.fetchKlines).mockClear()

  // full 模式再次同步
  await manager.run(undefined, undefined, undefined, true)

  // fetchKlines 的 from 应是 0（重置了状态），而非 2001
  const callFrom = vi.mocked(mockSource.fetchKlines).mock.calls[0][2]
  expect(callFrom).toBe(0)
})
```

- [ ] **Step 7: 运行全部测试确保通过**

Run: `pnpm --filter @hon/trading-agents/market-data-sync test`
Expected: All tests PASS (包括新增的 3 个测试)

- [ ] **Step 8: Commit**

```bash
git add packages/market-data-sync/src/sync-manager.ts packages/market-data-sync/test/sync-manager.test.ts
git commit -m "feat(sync): add symbol filter and full backfill options"
```

---

### Task 2: CLI — 添加 --symbol 和 --full 参数

**Files:**
- Modify: `packages/market-data-sync/src/cli.ts`

- [ ] **Step 1: 扩展 CliArgs 接口**

```typescript
interface CliArgs {
  command: 'sync' | 'status'
  exchange?: string
  interval?: string
  symbols?: string[]
  full?: boolean
}
```

- [ ] **Step 2: 添加参数解析逻辑**

在 `parseArgs()` 中添加：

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
        // 支持多次: --symbol BTC-USDT-SWAP --symbol ETH-USDT-SWAP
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

- [ ] **Step 3: 将 symbols 和 full 传递给 SyncManager.run()**

```typescript
const reports = await manager.run(args.exchange, args.interval, args.symbols, args.full)
```

- [ ] **Step 4: 运行现有测试确保 CLI 改动不影响核心逻辑**

Run: `pnpm --filter @hon/trading-agents/market-data-sync test`
Expected: All tests PASS

- [ ] **Step 5: Commit**

```bash
git add packages/market-data-sync/src/cli.ts
git commit -m "feat(sync): add --symbol and --full CLI flags"
```

---

## Self-Review

**1. Spec Coverage:**
- `--symbol` 参数 ✅ — Task 1 (SyncManager) + Task 2 (CLI)
- 增量同步（已存在）✅ — 无需额外实现
- `--full` 强制全量 ✅ — Task 1 Step 4 (resetSession)
- 向后兼容 ✅ — 新增参数均为可选，不传时行为不变

**2. Placeholder Check:** 无占位符，所有代码片段完整

**3. Type Consistency:**
- `run(exchange?, interval?, symbols?, full?)` — 签名在 Task 1 定义，Task 2 使用，一致
- `syncExchange(exName, exCfg, intervalFilter?, symbolsFilter?, full?)` — 内部一致
- `syncSymbol(source, exchange, symbol, interval, report, full?)` — 内部一致
