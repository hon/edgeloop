# Tasks: PytdxAdapter 添加 symbolFilter + 启用日线同步

- [x] 1.1 导入 SymbolFilter 类型
- [x] 1.2 添加 symbolFilter 私有字段和构造参数
- [x] 1.3 添加 passFilter 私有方法
- [x] 1.4 修改 fetchSymbols() 应用过滤

## 1. PytdxAdapter 添加 symbolFilter 支持

**上下文**：PytdxAdapter.fetchSymbols() 当前直接返回全量 A 股标的列表，不做过滤。
需要添加与 TickFlow 一致的过滤能力：按代码前缀筛选 + 按名称排除 ST。

**改动文件**：`src/data-storage/sync-engine/src/sources/pytdx/pytdx-adapter.ts`

### 1.1 导入 SymbolFilter 类型

在 `pytdx-adapter.ts` 的 import 段添加 `SymbolFilter` 类型导入：

```typescript
import type { SymbolFilter } from '../../config'
```

### 1.2 添加 symbolFilter 私有字段和构造参数

在 `maxRetries` 字段后添加 `symbolFilter` 字段：

```typescript
export class PytdxAdapter implements SyncSource {
  readonly exchange = 'PYTDX'
  readonly kind = 'a-stock' as const

  private maxRetries: number
  private symbolFilter?: SymbolFilter    // ← 新增

  /**
   * @param config - 适配器配置
   * @param config.maxRetries - 失败后最大重试次数（默认 3）
   * @param config.symbolFilter - 标的过滤规则（可选）
   */
  constructor(config: { maxRetries?: number; symbolFilter?: SymbolFilter } = {}) {
    this.maxRetries = config.maxRetries ?? 3
    this.symbolFilter = config.symbolFilter    // ← 新增
  }
```

### 1.3 添加 passFilter 私有方法

在 `connect()` 方法前添加过滤逻辑（与 TickFlowAdapter 的 `passFilter` 模式一致）：

```typescript
  /**
   * 对 Instrument 应用过滤规则。
   * 无规则时不过滤（返回 true）。
   */
  private passFilter(sec: { code: string; name: string }): boolean {
    if (!this.symbolFilter) return true
    const { codePrefixes, excludeNamePatterns } = this.symbolFilter
    if (codePrefixes && codePrefixes.length > 0) {
      const match = codePrefixes.some(p => sec.code.startsWith(p))
      if (!match) return false
    }
    if (excludeNamePatterns && excludeNamePatterns.length > 0) {
      const matched = excludeNamePatterns.some(p => sec.name.includes(p))
      if (matched) return false
    }
    return true
  }
```

### 1.4 修改 fetchSymbols() 应用过滤

修改 `fetchSymbols()` 方法，在解析证券 JSON 时同时提取 `code` 和 `name`，返回前应用 `passFilter`：

```typescript
  async fetchSymbols(): Promise<string[]> {
    const allSecurities: Array<{ code: string; name: string }> = []

    for (const exchange of ['SH', 'SZ'] as const) {
      const result = await this.execPython(
        ['securities', '--exchange', exchange],
        `获取 ${exchange} 证券列表`,
      )
      const lines = result.stdout.trim().split('\n').filter(l => l.trim())
      for (const line of lines) {
        try {
          const sec = JSON.parse(line) as { code: string; name: string }
          if (sec.code) {
            allSecurities.push({ code: sec.code, name: sec.name || '' })
          }
        } catch {
          console.warn('[PYTDX] 跳过无法解析的证券行:', line.slice(0, 80))
        }
      }
    }

    // 应用过滤
    if (this.symbolFilter) {
      const filtered = allSecurities.filter(s => this.passFilter(s))
      const skipped = allSecurities.length - filtered.length
      if (skipped > 0) {
        console.log(`[PYTDX] 过滤: ${allSecurities.length} → ${filtered.length} 个标的（跳过 ${skipped} 个）`)
      }
      return filtered.map(s => s.code)
    }

    return allSecurities.map(s => s.code)
  }
```

**验证方法**：
```bash
# 编译检查
cd /Users/hon/dad/work/ai-coding/trading-agents && pnpm -F @hon/trading-agents/sync-engine build 2>&1
```

---

- [x] 2.1 导入 SymbolFilter 类型
- [x] 2.2 更新 PYTDX 注册代码

## 2. cli.ts 注册 PYTDX 带 symbolFilter 配置

**上下文**：cli.ts 已注册 PYTDX 源但不带 symbolFilter。需配置与 TICKFLOW 一致的过滤规则。

**改动文件**：`src/data-storage/sync-engine/src/cli.ts`

### 2.1 导入 SymbolFilter 类型

```typescript
import type { SymbolFilter } from './config'
```

### 2.2 更新 PYTDX 注册代码

将现有注册代码从：
```typescript
SyncManager.registerSource('PYTDX', () => new PytdxAdapter({
  maxRetries: 3,
}))
```

改为：
```typescript
const aStockFilter: SymbolFilter = {
  codePrefixes: ['3', '6', '0'],
  excludeNamePatterns: ['ST'],
}

SyncManager.registerSource('PYTDX', () => new PytdxAdapter({
  maxRetries: 3,
  symbolFilter: aStockFilter,
}))
```

**验证方法**：
```bash
cd /Users/hon/dad/work/ai-coding/trading-agents && pnpm -F @hon/trading-agents/sync-engine build 2>&1
```

---

- [x] 3.1 添加 PYTDX 配置块

## 3. sync.config.json 启用 PYTDX 日线同步

**上下文**：当前 sync.config.json 只有 OKX 和 TICKFLOW 的配置。需要添加 PYTDX 配置块并启用。

**改动文件**：`data/market-data-sync/sync.config.json`

### 3.1 添加 PYTDX 配置块

在 `exchanges` 中添加 PYTDX 节点：

```json
{
  "exchanges": {
    "OKX": { ... },
    "TICKFLOW": { ... },
    "PYTDX": {
      "enabled": true,
      "intervals": ["1d"],
      "symbols": "all",
      "symbolFilter": {
        "codePrefixes": ["3", "6", "0"],
        "excludeNamePatterns": ["ST"]
      },
      "backfill": {
        "batchSize": 50,
        "maxConcurrent": 3,
        "countPerBatch": 5000
      },
      "request": {
        "maxRetries": 3,
        "baseDelayMs": 2000,
        "maxDelayMs": 30000
      },
      "autoSync": {
        "enabled": false,
        "marketType": "a-stock",
        "timezone": "Asia/Shanghai",
        "closeHour": 15,
        "closeMinute": 0
      }
    }
  }
}
```

> 注意：`autoSync.enabled` 设为 `false`，因为 pytdx 仅用于全量回填（`fetchKlines` 在 `_from > 0` 时返回空）。日线数据通过 `--full` 标志手动触发全量同步。TICKFLOW 仍作为增量同步源。

**验证方法**：
```bash
# 确认 JSON 语法正确
cd /Users/hon/dad/work/ai-coding/trading-agents && python3 -c "import json; json.load(open('data/market-data-sync/sync.config.json'))" && echo "JSON valid"
```

### 3.2 运行一次验证

执行 PYTDX 全量回填验证日线数据可正常同步：
```bash
cd /Users/hon/dad/work/ai-coding/trading-agents && pnpm sync --exchange PYTDX --full 2>&1
```

> 此命令执行全量回填（仅回填未同步过的标的），预期输出过滤统计日志和同步报告。

---

## 自检清单

- [x] Spec 覆盖：所有 spec requirement 有对应实现代码
- [x] Placeholder 扫描：无 `// TODO` 或占位实现残留
- [x] 类型一致性：`SymbolFilter` 类型与 `config.ts` 定义一致，无重复定义
- [x] 编译通过：`pnpm -F @hon/trading-agents/market-data-sync build` ESM/CJS 成功（DTS 的 okx 预存错误无关）
- [x] 日志格式：过滤日志格式与 TICKFLOW 一致（`[PYTDX]` 前缀）
