## Why

PytdxAdapter 已实现基础数据同步能力，但缺少标的过滤功能，无法像 TickFlow 那样按代码前缀、名称模式排除非目标标的。这导致 PYTDX 同步时会拉取全量 A 股（含 ST、科创板等不需要的标的），浪费带宽和存储，且数据源之间过滤行为不一致。

## What Changes

- **PytdxAdapter** 构造函数新增可选的 `symbolFilter` 配置参数，在 `fetchSymbols()` 中应用过滤逻辑（代码前缀过滤 + 名称模式排除）
- **cli.ts** 注册 PYTDX 源时传入与 TICKFLOW 一致的 `symbolFilter` 配置
- **sync.config.json** 新增并启用 PYTDX 配置块，开启 `1d` 日线周期同步

## Capabilities

### New Capabilities

无新增 capability。`symbolFilter` 是 [data-storage--sync-engine--pytdx-source](https://github.com/hon/trading-agents/blob/main/openspec/specs/data-storage--sync-engine--pytdx-source/spec.md) 中已规划的 Phase 2.6 配置项，本次实现补齐。

### Modified Capabilities

- `data-storage--sync-engine--pytdx-source`: PytdxAdapter 新增 `symbolFilter` 配置支持，在 `fetchSymbols()` 中应用过滤规则；cli.ts 注册时传入过滤配置；sync.config.json 启用 PYTDX 日线同步

## Impact

- `src/data-storage/sync-engine/src/sources/pytdx/pytdx-adapter.ts` — 构造函数接收 `symbolFilter`，`fetchSymbols()` 应用过滤
- `src/data-storage/sync-engine/src/cli.ts` — 注册 PYTDX 源时传入 symbolFilter 配置
- `data/market-data-sync/sync.config.json` — 新增 PYTDX 配置块
