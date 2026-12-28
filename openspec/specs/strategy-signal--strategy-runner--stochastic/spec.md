# 随机指标规则规范

## Purpose

随机指标（Stochastic Oscillator）规则用于检测 %K 线的超买超卖区域以及 %K 线与 %D 线的交叉信号。基于 wickra 库的 Stochastic 计算实现，支持自定义周期和阈值。

## 依赖

- 依赖 `wickra` 库进行 Stochastic 计算
- 输入数据需包含完整的 `high`、`low`、`close` 价格序列
- 最低数据长度需大于 %K 周期（默认 14）
- wickra Stochastic 输出格式为平坦数组：`[k, d]` 重复

## Requirements

### Requirement: 随机指标超买超卖检测
该系统 SHALL 利用 Stochastic 指标检测 %K 线进入超买或超卖区域。

#### Scenario: 超卖区域
- **WHEN** signal 设置为 "oversold"，且 %K 值低于 20
- **THEN** 返回匹配描述 "Stochastic 超卖 (K: {value})"

#### Scenario: 超买区域
- **WHEN** signal 设置为 "overbought"，且 %K 值高于 80
- **THEN** 返回匹配描述 "Stochastic 超买 (K: {value})"

#### Scenario: 正常区域不匹配
- **WHEN** %K 值在 20-80 之间
- **THEN** 返回 null

### Requirement: 随机指标 K/D 交叉检测
该系统 SHALL 检测 %K 线与 %D 线的交叉信号。

#### Scenario: K 线上穿 D 线（cross_up）
- **WHEN** signal 设置为 "cross_up"，且当前 bar %K 在 %D 之上（前一根 bar %K 在 %D 之下）
- **THEN** 返回匹配描述 "Stochastic K 线上穿 D 线"

#### Scenario: K 线下穿 D 线（cross_down）
- **WHEN** signal 设置为 "cross_down"，且当前 bar %K 在 %D 之下（前一根 bar %K 在 %D 之上）
- **THEN** 返回匹配描述 "Stochastic K 线下穿 D 线"

### Requirement: 随机指标自定义参数
该系统 SHALL 支持自定义 %K 周期、%D 周期和阈值。

#### Scenario: 自定义参数
- **WHEN** 传入 { kPeriod: 10, dPeriod: 5, overbought: 85, oversold: 15 }
- **THEN** 使用指定参数计算 Stochastic
