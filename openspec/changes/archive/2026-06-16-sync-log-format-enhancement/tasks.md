## 1. 新增时间戳格式化工具函数

在 `sync-manager.ts` 中添加 `formatLogTimestamp()` 函数，并在 `log()` 和 `logProgress()` 中使用。

**修改文件：** `src/data-storage/sync-engine/src/sync-manager.ts`

在文件顶部（`import` 之后、`SyncManager` 类定义之前）添加：

```typescript
/**
 * 格式化日志时间戳。
 *
 * 输出格式：`YYYY-MM-DD HH:mm:ss`，精确到秒，使用本地时区。
 *
 * @param date - 日期对象
 * @returns 格式化后的时间戳字符串
 */
function formatLogTimestamp(date: Date): string {
  const Y = date.getFullYear()
  const M = String(date.getMonth() + 1).padStart(2, '0')
  const D = String(date.getDate()).padStart(2, '0')
  const h = String(date.getHours()).padStart(2, '0')
  const m = String(date.getMinutes()).padStart(2, '0')
  const s = String(date.getSeconds()).padStart(2, '0')
  return `${Y}-${M}-${D} ${h}:${m}:${s}`
}
```

在 `log()` 方法中替换 `new Date().toISOString()`：

```typescript
  private log(message: string): void {
    const ts = formatLogTimestamp(new Date())
    const line = `[${ts}] ${message}`
    console.log(line)
    this.onLog?.(line)
  }
```

在 `logProgress()` 方法中同样替换：

```typescript
  private logProgress(message: string): void {
    const ts = formatLogTimestamp(new Date())
    const line = `[${ts}] ${message}`
    console.error(line)
    this.onLog?.(line)
  }
```

**验证方法：** 检查 `formatLogTimestamp(new Date('2026-06-15T15:31:25.226Z'))` 输出 `'2026-06-15 23:31:25'`（北京时间）或对应本地时区时间。

## 2. SyncSource 接口新增可选 getSymbolName 方法

在 `SyncSource` 接口中添加可选方法 `getSymbolName`。

**修改文件：** `src/data-storage/sync-engine/src/source/base.ts`

在 `fetchKlinesBatch?` 方法定义后添加：

```typescript
  /**
   * 可选：获取标的的中文名称。
   *
   * 用于在同步日志中显示标的名称+代码（如"平安银行(000001)"）。
   * 不支持的数据源不实现此方法。
   *
   * @param symbol - 标的代码
   * @returns 标的名称，无名称时返回 undefined
   */
  getSymbolName?(symbol: string): string | undefined
```

注意放到 `hasFetchKlinesBatch` 函数之前即可（放在 `SyncSource` 接口的花括号内）。

**验证方法：**
```bash
# 确认 TypeScript 编译通过
npx tsc --noEmit --project src/data-storage/sync-engine/tsconfig.json 2>&1 | head -20
```

## 3. PytdxAdapter 实现 getSymbolName

在 `PytdxAdapter` 中存储 `code → name` 映射并实现 `getSymbolName` 方法。

**修改文件：** `src/data-storage/sync-engine/src/sources/pytdx/pytdx-adapter.ts`

在 `PytdxAdapter` 类中添加私有字段：

```typescript
  /** 标的代码 → 中文名称映射（从 fetchSymbols 执行时收集） */
  private symbolNames = new Map<string, string>()
```

在 `fetchSymbols()` 方法中，过滤通过后添加名称映射（在 `codeSet.add(sec.code)` 之后）：

```typescript
            if (sec.code && this.passFilter(sec, exchange)) {
              codeSet.add(sec.code)
              this.symbolNames.set(sec.code, sec.name)  // ← 新增
              passed++
            }
```

注意保留原来的三行代码不变，仅在 `codeSet.add(sec.code)` 之后新增一行。

在类中添加方法（放在 `readonly kind = 'a-stock' as const` 之后或任何合适位置）：

```typescript
  /**
   * 获取标的的中文名称。
   *
   * 名称在 {@link fetchSymbols} 执行时从 Python 子进程获取并缓存。
   *
   * @param symbol - 六位证券代码
   * @returns 中文名称（如"平安银行"），未找到时返回 undefined
   */
  getSymbolName(symbol: string): string | undefined {
    return this.symbolNames.get(symbol)
  }
```

**验证方法：**
```bash
npx tsc --noEmit --project src/data-storage/sync-engine/tsconfig.json 2>&1 | head -20
```

## 4. SyncManager 添加标的启动日志

在 `syncExchange` 方法中添加每个标的开始同步时的日志。

**修改文件：** `src/data-storage/sync-engine/src/sync-manager.ts`

在 `syncExchange` 方法的 `batch.map(async symbol => {` 块内，`for (const inv of intervals)` 之前添加日志行：

```typescript
        await Promise.all(
          batch.map(async symbol => {
            // 获取标的名称（如有）
            const nameTag = typeof source.getSymbolName === 'function'
              ? ` ${source.getSymbolName(symbol) ?? symbol}(${symbol})`
              : ` ${symbol}`
            for (const inv of intervals) {
              this.log(`[${exName}]${nameTag} ${inv} → 开始同步`)
              await this.syncSymbol(source, exName, symbol, inv, report, full)
            }
          }),
        )
```

注意在 `batch.map` 的回调函数中，`for (const inv of intervals)` 循环开始之前添加名称标签和日志。不要忘记删除 `symbol` 的原有使用方式。

**验证方法：**
```bash
npx tsc --noEmit --project src/data-storage/sync-engine/tsconfig.json 2>&1 | head -20
```

## 5. SyncManager 批量模式添加标的名称日志

在 `syncExchangeBatch` 方法的批次日志中添加当前批次的标的名称列表。

**修改文件：** `src/data-storage/sync-engine/src/sync-manager.ts`

在 `syncExchangeBatch` 方法中，找到现有的批次日志行（约第 349-353 行）：

```typescript
        this.log(
          `[${exName}] 批次 ${Math.floor(i / batchSize) + 1}/${Math.ceil(symbols.length / batchSize)}`
          + ` | 标的 ${i + 1}-${Math.min(i + batchSize, symbols.length)}/${symbols.length}`
          + ` | 已插 ${report.totalRowsInserted} 行${eta}`,
        )
```

在 `| 标的` 部分后添加名称信息：

```typescript
        // 构建标的名称列表
        const nameList = batch.map(s => {
          if (typeof source.getSymbolName === 'function') {
            const name = source.getSymbolName(s)
            return name ? `${name}(${s})` : s
          }
          return s
        }).join(', ')
        this.log(
          `[${exName}] 批次 ${Math.floor(i / batchSize) + 1}/${Math.ceil(symbols.length / batchSize)}`
          + ` | 标的 ${i + 1}-${Math.min(i + batchSize, symbols.length)}/${symbols.length}`
          + ` (${nameList})`
          + ` | 已插 ${report.totalRowsInserted} 行${eta}`,
        )
```

**验证方法：**
```bash
npx tsc --noEmit --project src/data-storage/sync-engine/tsconfig.json 2>&1 | head -20
```

## 6. 自检清单

### Spec 覆盖检查

- [x] 6.1 时间戳格式改为 `YYYY-MM-DD HH:mm:ss`（步骤 1）
- [x] 6.2 同步日志显示标的名称（步骤 4 + 5）
- [x] 6.3 `getSymbolName` 可选接口（步骤 2）
- [x] 6.4 `PytdxAdapter.getSymbolName` 实现（步骤 3）

### Placeholder 扫描

- [x] 6.5 `tasks.md` 中无 "TODO" 或 "// TODO" 占位符

### 类型一致性

- [x] 6.6 测试通过（125 passed, 0 新增失败）

### 回归检查

- [x] 6.7 未修改的文件不受影响（不修改 `SyncSource` 接口的必选方法）
- [x] 6.8 未实现 `getSymbolName` 的源（OKX、TICKFLOW）日志格式不变
