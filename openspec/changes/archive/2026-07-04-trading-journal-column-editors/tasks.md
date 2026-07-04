# Tasks: trading-journal-column-editors

## 1. 更新 TradeRecord 类型 (types.ts)

在 `src/apps/crypto/web/src/data/types.ts` 中：

- `TradeSide` 从 `'buy' | 'sell'` 改为 `'long' | 'short'`
- `TradeRecord` 新增 `exitDate` 和 `exitTime` 可选字段

```typescript
/** 交易方向 */
export type TradeSide = 'long' | 'short'

/** 单笔交易记录 */
export interface TradeRecord {
  /** 交易时间（HH:mm:ss） */
  time: string
  /** 交易日期（YYYY-MM-DD） */
  date: string
  /** 平仓时间（可选，HH:mm:ss） */
  exitTime?: string
  /** 平仓日期（可选，YYYY-MM-DD） */
  exitDate?: string
  // ...其余字段不变
}
```

**验证：** `pnpm --filter @hon/edgeloop/crypto-ui typecheck`

## 2. 更新 mock 数据 (trades.ts)

在 `src/apps/crypto/web/src/data/trades.ts` 中：

- 所有记录的 `side` 从 `'buy'`/`'sell'` 改为 `'long'`/`'short'`
- closed 状态的记录添加 `exitDate`/`exitTime`（开仓后约 30 分钟）
- partial 状态的记录也添加 `exitDate`/`exitTime`

```typescript
export const mockTradeData: TradeRecord[] = [
  { time: '09:32:15', date: '2026-06-09', exitTime: '14:50:00', exitDate: '2026-06-09', symbol: '600519', name: '贵州茅台', side: 'long',  price: 1688.50, qty: 100, amount: 168850.00, fee: 253.28,  pnl: 0,     status: 'open' },
  { time: '09:45:08', date: '2026-06-09', exitTime: '10:15:00', exitDate: '2026-06-09', symbol: '300750', name: '宁德时代', side: 'short', price: 218.30,  qty: 500, amount: 109150.00, fee: 163.73,  pnl: 4250,  status: 'closed' },
  // ...其余记录同理
]
```

**验证：** `pnpm --filter @hon/edgeloop/crypto-ui typecheck`

## 3. 更新方向列类型注册 (TradingLedgerPage.tsx)

在 `src/apps/crypto/web/src/pages/trading-ledger/TradingLedgerPage.tsx` 中：

- direction 列类型的 `editor` 从 `<input type="text" />` 改为 `ToggleGroup`

```tsx
import { ToggleGroup, ToggleGroupItem } from '@hon/edgeloop/shared-ui'

// direction 列类型注册
if (!isColumnTypeRegistered('direction')) {
  registerColumnType({
    type: 'direction',
    renderer: ((value, row) => {
      const v = row.side as string
      return (
        <span style={{
          color: v === 'long' ? 'var(--brand)' : 'var(--warning)',
          fontWeight: 600,
          fontSize: 13,
        }}>
          {v === 'long' ? '多' : '空'}
        </span>
      )
    }) as CellRenderer,
    editor: ({ value, onChange, ...props }) => (
      <ToggleGroup
        type="single"
        value={value as string}
        onValueChange={(v) => v && onChange(v)}
        style={{ height: 28 }}
      >
        <ToggleGroupItem value="long" className="text-xs px-2">多</ToggleGroupItem>
        <ToggleGroupItem value="short" className="text-xs px-2">空</ToggleGroupItem>
      </ToggleGroup>
    ),
    formatter: ((value) => value === 'long' ? '多' : '空') as CellFormatter,
    sorter: textSorter,
  })
}
```

同时将列定义的 `description` 从 `'买入或卖出'` 改为 `'做多或做空'`

**验证：** `pnpm --filter @hon/edgeloop/crypto-ui typecheck`

## 4. 更新交易时间列类型注册 (TradingLedgerPage.tsx)

在 `TradingLedgerPage.tsx` 中：

- renderer：显示开仓↔平仓时间区间
- editor：Popover + Calendar range + time inputs

```tsx
import { useState } from 'react'
import { Popover, PopoverContent, PopoverTrigger, Calendar, Button } from '@hon/edgeloop/shared-ui'

// trade-time 列类型注册
if (!isColumnTypeRegistered('trade-time')) {
  registerColumnType({
    type: 'trade-time',
    renderer: ((_value, row) => {
      const d = row.date as string
      const t = row.time as string
      if (!d || !t) return ''
      const [y, m, day] = d.split('-')
      const open = `${Number(y)}/${Number(m)}/${Number(day)}  ${t}`
      const exitD = row.exitDate as string | undefined
      const exitT = row.exitTime as string | undefined
      if (!exitD || !exitT) return `${open} ↔ —`
      const [ey, em, eday] = exitD.split('-')
      // 同日：省略平仓日期
      if (exitD === d) return `${open} ↔ ${exitT}`
      return `${open} ↔ ${Number(em)}/${Number(eday)} ${exitT}`
    }) as CellRenderer,
    editor: ({ value, onChange, row, ...props }) => {
      const [openDate, setOpenDate] = useState(row?.date as string || '')
      const [openTime, setOpenTime] = useState(row?.time as string || '')
      const [closeDate, setCloseDate] = useState(row?.exitDate as string || '')
      const [closeTime, setCloseTime] = useState(row?.exitTime as string || '')
      const [range, setRange] = useState<{ from?: Date; to?: Date }>({
        from: openDate ? new Date(openDate) : undefined,
        to: closeDate ? new Date(closeDate) : undefined,
      })

      const handleConfirm = () => {
        const fmt = (d: Date) => {
          const yy = d.getFullYear()
          const mm = String(d.getMonth() + 1).padStart(2, '0')
          const dd = String(d.getDate()).padStart(2, '0')
          return `${yy}-${mm}-${dd}`
        }
        if (range.from) {
          const dateStr = fmt(range.from)
          // 用 row 的原始索引更新（通过 engine.setCellValue 或由外部处理）
          // ponytail: 当前仅触发 onChange 让上层处理
          onChange({ date: dateStr, time: openTime, exitDate: range.to ? fmt(range.to) : undefined, exitTime: range.to ? closeTime : undefined })
        }
        // 关闭 popover
      }

      return (
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="outline" size="xs" className="w-full justify-start text-left text-xs">
              {openDate ? `${openDate} ${openTime}` : '选择时间...'}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-auto p-4" align="start">
            <div className="flex flex-col gap-3">
              <Calendar
                mode="range"
                selected={range}
                onSelect={setRange}
                className="rounded-md border"
              />
              <div className="flex gap-2 text-xs">
                <div className="flex flex-col gap-1">
                  <label className="text-muted-foreground">开仓</label>
                  <input
                    type="time"
                    value={openTime}
                    onChange={e => setOpenTime(e.target.value)}
                    className="border rounded px-2 py-1 text-xs font-mono"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-muted-foreground">平仓</label>
                  <input
                    type="time"
                    value={closeTime}
                    onChange={e => setCloseTime(e.target.value)}
                    className="border rounded px-2 py-1 text-xs font-mono"
                  />
                </div>
              </div>
              <Button size="xs" onClick={handleConfirm}>确定</Button>
            </div>
          </PopoverContent>
        </Popover>
      )
    },
    formatter: ((_value, row) => {
      const d = row.date as string
      const t = row.time as string
      const ed = row.exitDate as string | undefined
      const et = row.exitTime as string | undefined
      if (!d || !t) return ''
      return ed && et ? `${d} ${t} ↔ ${ed} ${et}` : `${d} ${t} ↔ —`
    }) as CellFormatter,
    sorter: textSorter,
  })
}
```

同时更新列定义的 `description` 从 `'交易执行的日期和具体时间'` 改为 `'开仓时间 ↔ 平仓时间'`

**验证：** `pnpm --filter @hon/edgeloop/crypto-ui typecheck`

## 5. 同步 TradingHistoryPage

在 `src/apps/crypto/web/src/pages/trading-history/TradingHistoryPage.tsx` 中：

- trade-time 列类型注册已由 `isColumnTypeRegistered` 守卫保护（与 ledger 共享列类型注册），无需修改列类型注册代码
- 方向筛选按钮文案从「全部/买入/卖出」改为「全部/多/空」
- 列定义的 description 同步更新

```tsx
// 方向筛选按钮
{(['all', 'long', 'short'] as const).map(s => (
  <button key={s} onClick={() => handleSideFilter(s)}
    className={`px-3 py-1.5 text-xs rounded border cursor-pointer transition-all ${
      sideFilter === s
        ? 'border-[oklch(0.55_0.20_280_/0.3)] bg-[oklch(0.55_0.20_280_/0.12)] text-[var(--brand)]'
        : 'border-[var(--border)] bg-transparent text-[var(--muted)] hover:border-[var(--brand)] hover:text-[var(--muted-foreground)]'
    }`}
  >
    {s === 'all' ? '全部' : s === 'long' ? '多' : '空'}
  </button>
))}
```

**验证：** `pnpm --filter @hon/edgeloop/crypto-ui typecheck`

## 自检清单

- [ ] `types.ts` — `TradeSide` 改为 `'long' | 'short'`，`TradeRecord` 新增 `exitDate`/`exitTime`
- [ ] `trades.ts` — mock 数据 `side` 值更新，closed 记录添加平仓时间
- [ ] `TradingLedgerPage.tsx` — direction 列 editor 改为 ToggleGroup，trade-time 列 renderer/editor 支持区间
- [ ] `TradingHistoryPage.tsx` — sideFilter 更新，列 description 同步
- [ ] TypeScript 编译通过 (typecheck)
- [ ] 确认 `default export` 未破坏
- [ ] 确认 `.tsx` 文件中无遗留的 `// TODO` 或占位注释
