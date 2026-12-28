# MACD 规则规范

## Purpose

MACD 规则用于检测快线（DIF）与慢线（DEA）的交叉信号以及柱线（histogram）方向变化。基于 wickra 库的 MACD 计算实现，支持自定义周期参数。

## 依赖

- 依赖 `wickra` 库进行 MACD 计算
- 输入数据需包含完整的 `close` 价格序列
- 最低数据长度需大于慢线周期（默认 26）

## Requirements

### Requirement: MACD 金叉死叉检测
该系统 SHALL 利用 MACD 指标检测 DIF 与 DEA 线的交叉信号。

#### Scenario: 金叉（bullish_cross）
- **WHEN** signal 设置为 "bullish_cross"，且当前 bar DIF 在 DEA 之上（前一根 bar 在 DEA 之下）
- **THEN** 返回匹配描述 "MACD 金叉"

#### Scenario: 死叉（bearish_cross）
- **WHEN** signal 设置为 "bearish_cross"，且当前 bar DIF 在 DEA 之下（前一根 bar 在 DEA 之上）
- **THEN** 返回匹配描述 "MACD 死叉"

#### Scenario: 无交叉不匹配
- **WHEN** DIF 与 DEA 方向不变
- **THEN** 返回 null

### Requirement: MACD 柱线方向检测
该系统 SHALL 支持检测 MACD 柱线（histogram）的方向变化。

#### Scenario: 柱线为正
- **WHEN** signal 设置为 "histogram_positive"，且 histogram 值大于 0
- **THEN** 返回匹配描述 "MACD 柱线为正"

#### Scenario: 柱线为负
- **WHEN** signal 设置为 "histogram_negative"，且 histogram 值小于 0
- **THEN** 返回匹配描述 "MACD 柱线为负"

### Requirement: MACD 自定义参数
该系统 SHALL 支持通过 `params` 自定义快线、慢线、信号线周期。

#### Scenario: 自定义周期
- **WHEN** 传入 { fastPeriod: 8, slowPeriod: 21, signalPeriod: 7 }
- **THEN** 使用指定参数计算 MACD
