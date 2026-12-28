# 布林带规则规范

## Purpose

布林带规则用于检测价格突破布林带上下轨以及带宽收窄（squeeze）现象。基于 wickra 库的 BollingerBands 计算实现，支持自定义周期和标准差倍数。

## 依赖

- 依赖 `wickra` 库进行布林带计算
- 输入数据需包含完整的 `close` 价格序列
- 最低数据长度需大于布林带周期（默认 20）
- wickra BollingerBands 输出格式为平坦数组：`[upper, middle, lower, bandwidth]` 重复

## Requirements

### Requirement: 布林带突破检测
该系统 SHALL 检测价格突破布林带上下轨。

#### Scenario: 突破上轨
- **WHEN** signal 设置为 "upper_breakout"，且收盘价高于布林带上轨
- **THEN** 返回匹配描述 "布林带上轨突破"

#### Scenario: 突破下轨
- **WHEN** signal 设置为 "lower_breakout"，且收盘价低于布林带下轨
- **THEN** 返回匹配描述 "布林带下轨突破"

#### Scenario: 在带内不匹配
- **WHEN** 收盘价在上轨和下轨之间
- **THEN** 返回 null

### Requirement: 布林带收窄检测
该系统 SHALL 检测布林带宽度收窄（squeeze）现象。

#### Scenario: 带宽收窄
- **WHEN** signal 设置为 "squeeze"，且当前带宽（上轨 - 下轨）/中轨 比例低于阈值
- **THEN** 返回匹配描述 "布林带收窄 (带宽: {value})"

### Requirement: 布林带自定义参数
该系统 SHALL 支持通过 params 自定义周期和标准差倍数。

#### Scenario: 自定义参数
- **WHEN** 传入 { period: 25, stdDev: 2.5 }
- **THEN** 使用指定参数计算布林带
