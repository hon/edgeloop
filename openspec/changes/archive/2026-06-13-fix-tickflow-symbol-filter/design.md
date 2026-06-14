## Context

`TickFlowAdapter.passFilter()` 第 90 行用 `inst.code` 匹配代码前缀。但 `Instrument.code` 的语义是"内部编码"（见 `types.ts`），而非 A 股 6 位证券代码。真实的证券代码在 `Instrument.symbol` 中，格式为 `"600519.SH"`。

## Fix

将 `tickflow-adapter.ts:90` 的：
```typescript
const match = codePrefixes.some(p => inst.code.startsWith(p))
```
改为：
```typescript
const stockCode = inst.symbol.split('.')[0]
const match = codePrefixes.some(p => stockCode.startsWith(p))
```

## Verification

修改后运行 `test/tickflow-adapter.test.ts` 和编译确认无回归。
