## ADDED Requirements

### Requirement: RuleContext 传递 symbol

`RuleContext` 接口 SHALL 新增 `symbol?: string` 字段。`createRuleContext()` SHALL 通过第三个可选参数 `symbol` 传递标的标识。`runOneShot` 在逐标的评估时 SHALL 将当前 symbol 传入 `createRuleContext`。

#### Scenario: 规则通过 ctx.symbol 获取标的代码

- **WHEN** 扫描 `PYTDX:600519`
- **THEN** 该标的的所有规则评估中 `ctx.symbol` 为 `'PYTDX:600519'`

#### Scenario: 递归子上下文继承 symbol

- **WHEN** 一条规则通过 `ctx.evaluateRule()` 调用另一条规则
- **THEN** 子 RuleContext 的 `symbol` 与父上下文相同

### Requirement: 板块选择规则

系统 SHALL 提供 `board-select` 规则，根据 symbol 代码前缀过滤板块。

#### Scenario: 主板股票通过

- **WHEN** symbol 为 `PYTDX:600519`（60 开头），params 中 `mainBoard: true`
- **THEN** 规则返回匹配信号

#### Scenario: 创业板股票被排除

- **WHEN** symbol 为 `PYTDX:300750`（30 开头），params 中 `gem: false`
- **THEN** 规则返回 null（不匹配）

### Requirement: 涨停检测规则

系统 SHALL 提供 `limit-up` 规则，检测最新 K 线是否触及涨停价。

#### Scenario: 触及涨停

- **WHEN** 前收盘 10.00，今日最高 11.00，主板 10% 限制，涨停价 = 11.00
- **THEN** `todayHigh >= limitPrice` → 返回匹配信号

#### Scenario: 未触及涨停

- **WHEN** 前收盘 10.00，今日最高 10.50，涨停价 = 11.00
- **THEN** 返回 null

### Requirement: 涨幅区间规则

系统 SHALL 提供 `price-gain-range` 规则，检测日涨幅是否在指定区间内。

#### Scenario: 涨幅在区间内

- **WHEN** 前收盘 10.00，今收 10.80（涨 8%），params `minPercent: 3, maxPercent: 10`
- **THEN** 返回匹配信号

#### Scenario: 涨幅低于下限

- **WHEN** 前收盘 10.00，今收 10.10（涨 1%），params `minPercent: 3`
- **THEN** 返回 null

### Requirement: ParamDef checkbox 类型

`ParamDef` 类型 SHALL 新增 `'checkbox'` 选项。RulePicker SHALL 为 checkbox 类型渲染 `<input type="checkbox">`，值为 boolean。

### Requirement: 板块选择默认选中

A 股 Scanner 加载规则后 SHALL 默认选中 `board-select`，且其 3 个板块参数默认全选。
