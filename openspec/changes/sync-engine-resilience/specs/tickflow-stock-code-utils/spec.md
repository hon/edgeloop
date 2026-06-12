# TickFlow A 股证券代码工具

## ADDED Requirements

### Requirement: getAStockSuffix 自动识别交易所后缀

系统 SHALL 提供 `getAStockSuffix(symbol)` 函数，根据六位 A 股证券代码的前缀自动返回对应的交易所后缀：
- `60xxxx`、`68xxxx` → `.SH`（上交所）
- `00xxxx`、`30xxxx` → `.SZ`（深交所）
- `4xxxxx`、`8xxxxx` → `.BJ`（北交所）

如果证券代码已包含 `.`（已带后缀），直接原样返回。无法匹配任何已知代码段的，保底返回 `.SH`（保持向后兼容）。

#### Scenario: 上交所主板代码识别
- **WHEN** 调用 `getAStockSuffix('600519')`
- **THEN** 返回 `'600519.SH'`

#### Scenario: 上交所科创板代码识别
- **WHEN** 调用 `getAStockSuffix('688981')`
- **THEN** 返回 `'688981.SH'`

#### Scenario: 深交所主板代码识别
- **WHEN** 调用 `getAStockSuffix('000001')`
- **THEN** 返回 `'000001.SZ'`

#### Scenario: 深交所创业板代码识别
- **WHEN** 调用 `getAStockSuffix('300750')`
- **THEN** 返回 `'300750.SZ'`

#### Scenario: 北交所代码识别
- **WHEN** 调用 `getAStockSuffix('831445')`
- **THEN** 返回 `'831445.BJ'`

#### Scenario: 已带后缀的代码不重复处理
- **WHEN** 调用 `getAStockSuffix('600519.SH')`
- **THEN** 返回 `'600519.SH'`

#### Scenario: 无法识别代码段保底 SH
- **WHEN** 调用 `getAStockSuffix('123456')`
- **THEN** 返回 `'123456.SH'`
