## Why

A 股 Scanner 需要板块筛选和涨幅检测能力。当前仅有通用技术指标规则，缺少 A 股专属规则：
- **板块选择**：无法按主板/创业板/科创板过滤，导致不同涨跌幅限制的股票混在一起扫描
- **涨停检测**：无法识别涨停板股票，这是 A 股超短线交易的核心信号
- **涨幅区间**：无法按实际涨跌幅度筛选

## What Changes

- **RuleContext 加 symbol**：`evaluate()` 现在能知道自己扫的是哪个标的，板块检测和涨停计算都需要
- **3 条新规则**：`board-select`（板块选择）、`limit-up`（涨停检测）、`price-gain-range`（涨幅区间）
- **ParamDef 扩展**：新增 `checkbox` 类型，支持布尔参数（板块勾选用）
- **RulePicker checkbox 渲染**：新增 checkbox 控件的渲染逻辑
- **A-shares server** 注册新规则，默认选中板块选择
- **涨停算法**：基于 symbol code 前缀（60→主板10%，300→创业板20%，688→科创板20%），`round(prevClose × (1+ratio), 2)`

## Capabilities

### New Capabilities

- `a-shares-rules`: A 股专属规则（板块选择、涨停检测、涨幅区间）

## Impact

- `strategy-runner/`: RuleContext + createRuleContext + runOneShot + 3 rules + register
- `shared/core-types/`: ParamDef 加 checkbox
- `shared/ui/`: RulePicker checkbox 渲染
- `apps/a-shares/`: server register + menu + ScannerPage 默认选中
