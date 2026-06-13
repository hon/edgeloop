# data-storage--sync-engine--adapters delta

## MODIFIED Requirements

### Requirement: TickFlowAdapter mapper 补充 dataSource 字段

TickFlowAdapter 的 `mappers.ts` SHALL 在构造 `ARawRow` 时新增 `dataSource: 'TICKFLOW'` 字段。

#### Scenario: TickFlow mapper 输出包含 dataSource

- **WHEN** `compactKlineToRows()` 将 TickFlow API 返回的 `CompactKlineData` 映射为 `ARawRow[]`
- **THEN** 每个 `ARawRow` 对象包含 `dataSource: 'TICKFLOW'`
- **AND** 其他字段映射行为不变

## ADDED Requirements

### Requirement: SyncManager 注册 PYTDX 源

`cli.ts` SHALL 通过 `SyncManager.registerSource('PYTDX', ...)` 注册 `PytdxAdapter` 工厂函数。

#### Scenario: PYTDX 源注册

- **WHEN** CLI 启动
- **THEN** `SyncManager.factories` 中包含 `'PYTDX'` 键
- **AND** 调用工厂函数返回 `PytdxAdapter` 实例，其 `exchange = 'PYTDX'`、`kind = 'a-stock'`
