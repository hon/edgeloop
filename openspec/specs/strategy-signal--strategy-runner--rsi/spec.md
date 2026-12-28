# RSI 规则规范

## Purpose

相对强弱指标（RSI）规则用于检测价格处于超买或超卖区域。基于 wickra 库的 RSI 计算实现，支持自定义周期和阈值。

## 依赖

- 依赖 `wickra` 库进行 RSI 计算
- 输入数据需包含完整的 `close` 价格序列
- 最低数据长度需大于 RSI 周期（默认 14）

## Requirements

### Requirement: RSI 超买超卖检测
该系统 SHALL 利用相对强弱指标 (RSI) 检测价格处于超买或超卖区域。

#### Scenario: 默认周期检测到超卖
- **WHEN** 使用默认参数（周期 14，超卖阈值 30）计算 RSI，最近一根 K 线的 RSI 值低于 30
- **THEN** 返回匹配描述 "RSI 超卖 (值: {value})"

#### Scenario: 默认周期检测到超买
- **WHEN** 使用默认参数（周期 14，超买阈值 70）计算 RSI，最近一根 K 线的 RSI 值高于 70
- **THEN** 返回匹配描述 "RSI 超买 (值: {value})"

#### Scenario: 自定义参数
- **WHEN** 传入自定义参数（周期 7，超买阈值 75，超卖阈值 25）
- **THEN** 使用指定参数计算并判断

#### Scenario: 正常区域不匹配
- **WHEN** RSI 值在 30-70 之间
- **THEN** 返回 null（不匹配）

### Requirement: RSI 信号类型选择
该系统 SHALL 支持通过 `signal` 参数指定检测类型。

#### Scenario: signal=oversold
- **WHEN** signal 设置为 "oversold"
- **THEN** 仅检测超卖，超买不触发

#### Scenario: signal=overbought
- **WHEN** signal 设置为 "overbought"
- **THEN** 仅检测超买，超卖不触发
