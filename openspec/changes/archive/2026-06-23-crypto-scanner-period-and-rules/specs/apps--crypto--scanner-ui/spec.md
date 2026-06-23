## ADDED Requirements

### Requirement: 周期选择（IntervalPicker）

用户 SHALL 可从可用 K 线周期中选择一个进行扫描，默认 1D。

#### Scenario: 显示周期选项
- **WHEN** 页面加载
- **THEN** 显示 5m/15m/30m/1h/4h/1D/1W 按钮组
- **THEN** 默认选中 1D

#### Scenario: 切换周期
- **WHEN** 用户点击某个周期按钮
- **THEN** 选中状态切换到该周期
- **THEN** 下次扫描使用新选中周期

### Requirement: 更多扫描规则

系统 SHALL 至少提供 3 条扫描规则供用户选择，包括 RSI 超卖、MACD 交叉、布林带触及。

#### Scenario: 动态加载规则列表
- **WHEN** 页面加载
- **THEN** 从 `GET /api/rules` 加载规则列表
- **THEN** 至少显示 3 条规则

## MODIFIED Requirements

### Requirement: 扫描执行

系统 SHALL 使用用户选择的周期和规则执行全市场扫描。

#### Scenario: 按选中参数扫描
- **WHEN** 用户点击开始扫描
- **THEN** 扫描请求中携带用户选择的 interval 和 ruleType
- **THEN** 服务端按指定周期拉取 K 线并执行规则
