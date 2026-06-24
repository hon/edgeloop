## ADDED Requirements

### Requirement: Rule type标识
Rule 接口 SHALL 支持可选的 `type` 字段，用于区分基础规则和规则模版。

- `type` 缺省时视为 `basic`
- `type` 设置为 `'template'` 的规则视为规则模版
- `type` 不影响 evaluate() 的执行逻辑，仅用于前端分组展示

#### Scenario: 基础规则无 type 字段
- **WHEN** 注册一条不设置 type 的 Rule
- **THEN** 该规则在前端显示在"扫描规则"区域

#### Scenario: 模版规则设置 type 为 template
- **WHEN** 注册一条 `type: 'template'` 的 Rule
- **THEN** 该规则在前端显示在"规则模版"区域

### Requirement: 超卖反弹规则模版
系统 SHALL 提供 `oversold-bounce` 规则模版，该模版组合 RSI 指标和 MACD 指标进行判断。

判断逻辑：
1. 计算 RSI(14)，若 RSI >= 30 则不匹配
2. 计算 MACD(12,26,9)，扫描 MACD 柱线，查找最近一次由负转正（金叉）
3. 仅当 RSI 超卖 AND MACD 金叉同时满足时输出信号

#### Scenario: RSI 超卖且 MACD 金叉
- **WHEN** 标的 K 线数据显示 RSI < 30 且 MACD 柱线最新一次由负转正
- **THEN** evaluate() 返回非 null 的 RuleJudgement，verdict 为 LONG，evidence 包含 RSI 值和金叉说明

#### Scenario: RSI 未超卖
- **WHEN** 标的 K 线数据显示 RSI >= 30
- **THEN** evaluate() 返回 null

#### Scenario: MACD 无金叉
- **WHEN** 标的 K 线数据显示 MACD 柱线未出现由负转正
- **THEN** evaluate() 返回 null

### Requirement: API 返回规则 type
`GET /api/rules` SHALL 在返回的规则列表中包含 `type` 字段。

#### Scenario: 获取规则列表含 type
- **WHEN** 客户端请求 `GET /api/rules`
- **THEN** 返回的每条规则包含 `type` 字段（`'basic'` 或 `'template'`）

### Requirement: 前端按 type 分组展示
Scanner 页面 SHALL 根据规则的 `type` 字段，将规则分为两组展示：
- "扫描规则"区域：展示所有 `type` 为 basic（或缺省）的规则
- "规则模版"区域：展示所有 `type` 为 template 的规则

#### Scenario: 规则分组显示
- **WHEN** 前端加载规则列表，列表中包含 basic 和 template 两类规则
- **THEN** basic 规则显示在"扫描规则"区域，template 规则显示在"规则模版"区域

#### Scenario: 缺省 type 归为 basic
- **WHEN** 规则无 `type` 字段或 type 不为 `'template'`
- **THEN** 该规则显示在"扫描规则"区域
