## Why

TickFlowAdapter 的 `passFilter()` 在过滤 A 股标的时，错误地使用了 `Instrument.code`（内部编码）而非 `Instrument.symbol`（真实证券代码）来判断代码前缀。这导致 `codePrefixes: ['3', '6', '0']` 过滤几乎失效——仅 ~200 只标的巧合通过，而非预期的 ~4000+ 只。整个 A 股标的过滤形同虚设。

## What Changes

- **tickflow-adapter.ts**: `passFilter()` 中将 `inst.code.startsWith(p)` 改为 `inst.symbol.split('.')[0].startsWith(p)`

## Capabilities

无新增/修改 capability。修复的是现有 `TickFlowAdapter` 实现中的 bug。

## Impact

- `src/data-storage/sync-engine/src/sources/tickflow/tickflow-adapter.ts` — 一行逻辑修复
