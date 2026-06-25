# apps--crypto--rising-structure Specification

## Purpose
TBD - created by archiving change add-rising-structure-rule. Update Purpose after archive.
## Requirements
### Requirement: 上升结构规则模版

系统 SHALL 在 crypto server 中提供 `rising-structure` 规则模版，用于检测 HH（更高高点）/ HL（更高低点）主导的上升结构。

判断逻辑：
1. 调用内置 `market-structure` 规则（使用默认参数：period=14, baseAtrMult=1.5, minPoints=4）
2. 若 market-structure 返回上升趋势（value > 0），则输出信号
3. 若 market-structure 返回空或价值 <= 0，则不输出信号
4. 规则标记为 `type: 'template'`

#### Scenario: 上升趋势时检测到上升结构
- **WHEN** 标的 K 线数据呈现上升趋势（HH/HL 主导）
- **THEN** evaluate() 返回非 null 的 FactorValue，value > 0，evidence 包含"上升结构：HH/HL 主导"

#### Scenario: 下降趋势时无信号
- **WHEN** 标的 K 线数据呈现下降趋势（LH/LL 主导）
- **THEN** evaluate() 返回 null

#### Scenario: 震荡区间时无信号
- **WHEN** 标的 K 线数据处于震荡区间（无明确方向）
- **THEN** evaluate() 返回 null

#### Scenario: 数据不足时无信号
- **WHEN** K 线数据量不足以运行 market-structure 检测
- **THEN** evaluate() 返回 null

### Requirement: CRYPTO_RULE_IDS 注册

系统 SHALL 将 `rising-structure` 规则 ID 加入 crypto server 的 `CRYPTO_RULE_IDS` 数组，使其出现在 `GET /api/rules` 接口返回中。

#### Scenario: 规则出现在 API 返回中
- **WHEN** 客户端请求 `GET /api/rules`
- **THEN** 返回的规则列表中包含 `id: 'rising-structure'` 的项

