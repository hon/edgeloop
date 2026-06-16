## Why

同步日志是监控数据同步任务状态的核心工具。当前日志格式存在两个问题：时间戳使用 ISO 格式（`2026-06-15T15:31:25.226Z`）在浏览器和控制台中可读性差；日志中缺少标的名称和代码信息，运维人员无法直接从日志看出当前正在同步哪只股票。这两项改进将显著提升同步过程的监控体验和运维效率。

## What Changes

1. **时间戳格式优化**：将同步日志中的时间戳格式从 ISO 8601（`2026-06-15T15:31:25.226Z`）改为可读性更好的本地格式（`2026-06-15 15:31:25`），精确到秒
2. **标的名称显示**：在同步日志中新增被同步标的的名称和代码信息，例如在 `[PYTDX]` 数据源标识后显示 `平安银行(000001)`

## Capabilities

### New Capabilities

- `sync-log-readability`: 同步日志可读性增强，包括时间戳格式优化和标的名称显示

### Modified Capabilities

<!-- 无现有 spec 需要修改 -->

## Impact

- **src/data-storage/sync-engine/src/sync-manager.ts**: 修改 `log()` 和 `logProgress()` 方法的时间戳格式；在同步每个标的时添加标的名称日志
- **src/data-storage/sync-engine/src/sources/pytdx/pytdx-adapter.ts**: 在 `fetchSymbols()` 中保存 `code → name` 映射，新增 `getSymbolName()` 方法供 SyncManager 使用
- **src/data-storage/sync-engine/src/source/base.ts**: `SyncSource` 接口新增可选方法 `getSymbolName?()`
- **所有日志消费者**：日志格式变更后，所有读取日志的系统（admin 前端、CLI 终端）自动受益，无需额外修改
