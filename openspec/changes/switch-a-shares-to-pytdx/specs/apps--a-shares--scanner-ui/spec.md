# apps--a-shares--scanner-ui Delta Spec

## MODIFIED Requirements

### Requirement: A 股默认数据源

系统 SHALL 使用 `pytdx`（通达信）作为 A 股 Scanner 的默认数据源。

#### Scenario: 默认数据源
- **WHEN** 用户触发扫描而未显式选择数据源
- **THEN** 扫描请求中 `source` 参数为 `'pytdx'`

### Requirement: A 股 K 线周期选择

系统 SHALL 提供 3 档 A 股 K 线周期供用户选择：`1h`、`1D`、`1W`。

#### Scenario: 周期选择器显示 A 股周期
- **WHEN** Scanner 页面渲染完成
- **THEN** K 线周期选择器显示 3 个选项：1h、1D、1W
- **AND** 默认选中 `1D`

### Requirement: A 股扫描窗口计算

系统 SHALL 根据所选 K 线周期计算 A 股扫描窗口。

| 周期 | 扫描窗口 |
|------|---------|
| 1h | 60 天 |
| 1D | 365 天 |
| 1W | 730 天 |
