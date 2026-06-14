## MODIFIED Requirements

### Requirement: PytdxAdapter 支持 SymbolFilter

PytdxAdapter SHALL 接受可选的 `symbolFilter` 配置参数，并在 `fetchSymbols()` 返回前应用过滤规则。

**变更说明**：原 spec 的 Phase 2.2 仅要求实现基础的 `fetchSymbols()` 和 `fetchKlines()`，未包含过滤逻辑。Phase 2.6 的配置示例中已规划 `symbolFilter` 配置段，本次补齐 adapter 层实现。

**配置类型**：复用 `config.ts` 中的 `SymbolFilter` 接口。

**支持过滤条件**：
- `codePrefixes`：仅保留代码以指定前缀开头的标的
- `excludeNamePatterns`：排除名称中包含指定模式的标的
- `minListedDays`：暂不支持（需要 fetcher.py 扩展提供上市日期字段）

#### Scenario: PytdxAdapter 构造函数接受 symbolFilter

- **WHEN** 创建 `new PytdxAdapter({ symbolFilter: { codePrefixes: ['3', '6', '0'], excludeNamePatterns: ['ST'] } })`
- **THEN** adapter 实例应存储该过滤配置
- **AND** 不传 `symbolFilter` 时行为不变（返回全量标的）

#### Scenario: fetchSymbols 应用 codePrefixes 过滤

- **WHEN** `symbolFilter.codePrefixes` 为 `['3', '6', '0']`
- **AND** 调用 `adapter.fetchSymbols()`
- **THEN** 返回列表中仅包含代码以 `3`、`6`、`0` 开头的标的
- **AND** 代码以 `4`、`8`（北交所）等开头的标的被排除

#### Scenario: fetchSymbols 应用 excludeNamePatterns 过滤

- **WHEN** `symbolFilter.excludeNamePatterns` 为 `['ST']`
- **AND** 调用 `adapter.fetchSymbols()`
- **THEN** 返回列表中排除名称包含 `ST` 的标的

#### Scenario: fetchSymbols 无条件时返回全量

- **WHEN** 不传 `symbolFilter` 或传入空对象
- **AND** 调用 `adapter.fetchSymbols()`
- **THEN** 返回上海 + 深圳交易所的全量证券列表
- **AND** 不过滤任何标的

#### Scenario: 过滤统计日志

- **WHEN** 配置了 `symbolFilter` 且过滤了部分标的
- **THEN** `fetchSymbols()` 应在控制台打印过滤统计日志
- **AND** 日志格式为 `[PYTDX] 过滤: {总数} → {过滤后} 个标的（跳过 {跳过数} 个）`
