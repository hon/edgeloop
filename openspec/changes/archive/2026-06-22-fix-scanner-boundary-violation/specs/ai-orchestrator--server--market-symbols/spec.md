# 编排层市场标的查询 API 规范

## 概述

Orchestrator 暴露 `GET /api/v1/market/symbols` 端点，供下游应用（如 Scanner）查询指定数据源下的可用标的列表。

## ADDED Requirements

### Requirement: 查询可用标的

编排层 SHALL 提供 `GET /api/v1/market/symbols?source=<string>` 端点，返回指定数据源下的所有可用标的列表。

#### Scenario: 成功查询
- **WHEN** GET `/api/v1/market/symbols?source=TICKFLOW`
- **THEN** 返回 `{ symbols: [{ exchange: string, symbol: string }] }`，HTTP 200

#### Scenario: 缺少 source 参数
- **WHEN** GET `/api/v1/market/symbols` 且未传 `source` 参数
- **THEN** HTTP 400，响应中包含错误描述

#### Scenario: 指定 source 无数据
- **WHEN** GET `/api/v1/market/symbols?source=UNKNOWN` 且该数据源无数据
- **THEN** 返回 `{ symbols: [] }`，HTTP 200

#### Scenario: 数据库查询异常
- **WHEN** 数据库连接异常
- **THEN** HTTP 500，响应中包含错误描述

### Requirement: 查询实现

编排层 SHALL 通过直接 SQL 查询 `kline_crypto` 和 `kline_a` 表获取可用标的列表，不引入新的数据访问层依赖。

#### Scenario: 查询 crypto 数据源
- **WHEN** source 对应 crypto 类型数据源（如 `OKX`、`TICKFLOW`）
- **THEN** 查询 `kline_crypto` 表，`SELECT DISTINCT exchange, symbol WHERE exchange = <source>`

#### Scenario: 查询 A 股数据源
- **WHEN** source 对应 A 股数据源（如 `PYTDX`）
- **THEN** 查询 `kline_a` 表，`SELECT DISTINCT exchange, symbol WHERE exchange = <source>`

## ADDED to `openspec/specs/ai-orchestrator--server/spec.md`

以下内容将在归档时合并到 `openspec/specs/ai-orchestrator--server/spec.md`：

### 路由: 市场数据路由

| 方法 | 路径 | 认证 | 说明 |
|------|------|------|------|
| GET | `/api/v1/market/symbols` | 无 | 查询指定数据源下的可用标的列表 |
