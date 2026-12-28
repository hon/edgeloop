

## Purpose

同步日志的时间戳可读性与标的名展示。

## Requirements

### Requirement: 时间戳格式可读性

同步日志中的时间戳 SHALL 使用 `YYYY-MM-DD HH:mm:ss` 格式（精确到秒，24 小时制，本地时区），替代原有的 ISO 8601 格式。修改范围覆盖 `SyncManager` 的所有日志输出（`log()` 和 `logProgress()` 方法）。

#### Scenario: 日志行时间戳格式正确

- **WHEN** `SyncManager.log()` 或 `SyncManager.logProgress()` 被调用
- **THEN** 输出的日志行前缀为 `[YYYY-MM-DD HH:mm:ss]` 格式，例如 `[2026-06-15 15:31:25]`

#### Scenario: 时间戳精度到秒级

- **WHEN** `SyncManager.log()` 被调用
- **THEN** 时间戳精确到秒，不含毫秒和时区后缀（`Z`）

### Requirement: 同步日志显示标的名称

在同步每个标的时，日志中 SHALL 显示该标的的名称和代码，紧跟在数据源标识之后。格式为 `[数据源] 名称(代码)`，例如 `[PYTDX] 平安银行(000001)`。新增的 `SyncSource` 接口可选方法 `getSymbolName()` 提供名称获取入口，不要求所有数据源实现。

#### Scenario: PYTDX 同步时显示标的名称

- **WHEN** `SyncManager.syncExchange()` 对 `PYTDX` 数据源处理 `syncSymbol('000001', ...)`
- **THEN** 日志输出包含 `[PYTDX] 平安银行(000001)` 的行

#### Scenario: 无名称信息的数据源不显示名称

- **WHEN** 处理未实现 `getSymbolName()` 的数据源（如 OKX、TICKFLOW）
- **THEN** 日志格式不变，不显示标的名

### Requirement: 可选的 getSymbolName 接口

`SyncSource` 接口 SHALL 新增可选方法 `getSymbolName(symbol: string): string | undefined`。该方法默认不实现，实现它的数据源可以在日志中显示中文名称。`PytdxAdapter` SHALL 实现该方法，在 `fetchSymbols()` 执行时收集 `code → name` 映射。

#### Scenario: PYTDX 获取标的名称

- **WHEN** `PytdxAdapter.getSymbolName('000001')` 被调用
- **THEN** 返回 `'平安银行'`
- **WHEN** `PytdxAdapter.getSymbolName('600519')` 被调用
- **THEN** 返回 `'贵州茅台'`

#### Scenario: 未实现接口的数据源

- **WHEN** `typeof source.getSymbolName` 为 `'undefined'`
- **THEN** `SyncManager` 不在日志中添加标的名信息
